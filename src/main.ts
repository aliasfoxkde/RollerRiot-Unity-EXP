import { MatchEngine } from './sim/engine';
import { TeamAI } from './ai/team-ai';
import { Renderer3D } from './view/renderer3d';
import { InputHandler } from './view/input';
import { AudioSystem } from './view/audio';
import type { PlayerCommand, GameEvent } from './sim/types';

type GamePhase = 'start' | 'playing' | 'paused' | 'ended';

function main(): void {
  const webgl = document.getElementById('game') as HTMLCanvasElement;
  const hud = document.getElementById('hud') as HTMLCanvasElement;
  if (!webgl || !hud) throw new Error('Canvas elements not found');

  const engine = new MatchEngine(Date.now() % 100000);
  const input = new InputHandler();
  const audio = new AudioSystem();
  const riotAI = new TeamAI(0);
  const blitzAI = new TeamAI(1);

  let gamePhase: GamePhase = 'start';
  let lastTime = performance.now();
  const tickRate = 60;
  const tickInterval = 1000 / tickRate;
  let accumulator = 0;

  const initialState = engine.getState();
  const renderer = new Renderer3D(webgl, hud);
  renderer.buildSkaters(initialState.skaters.length);
  renderer.buildBall();
  renderer.setTeamColors(initialState.skaters);

  function resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    webgl.width = w;
    webgl.height = h;
    hud.width = w;
    hud.height = h;
    renderer.resize(w, h);
  }
  window.addEventListener('resize', resize);
  resize();

  function startGame(): void {
    gamePhase = 'playing';
    audio.resume();
    audio.whistle();
  }

  function restartGame(): void {
    const newEngine = new MatchEngine(Date.now() % 100000);
    Object.assign(engine, newEngine);
    gamePhase = 'playing';
    audio.whistle();
  }

  function processEvents(events: GameEvent[]): void {
    for (const event of events) {
      switch (event.type) {
        case 'play':
          audio.whistle();
          break;
        case 'pickup':
          audio.pickup();
          break;
        case 'pass':
          audio.pass();
          break;
        case 'push':
          audio.push();
          renderer.shake(3, 0.1);
          break;
        case 'guardBreak':
          audio.guardBreak();
          break;
        case 'ballLoose':
          audio.ballLoose();
          break;
        case 'goal': {
          audio.goal();
          renderer.shake(8, 0.3);
          const state = engine.getState();
          const zone = event.team === 0 ? state.arena.riotZone : state.arena.blitzZone;
          const color = event.team === 0 ? '#FF2E91' : '#B7F52B';
          renderer.spawnParticles(zone, color, 30);
          break;
        }
        case 'overtime':
          audio.whistle();
          break;
        case 'finished':
          gamePhase = 'ended';
          audio.whistle();
          break;
      }
    }
  }

  function gameLoop(currentTime: number): void {
    const deltaTime = currentTime - lastTime;
    lastTime = currentTime;
    const dt = deltaTime / 1000;

    if (gamePhase === 'start') {
      renderer.render(engine.getState(), [], dt, gamePhase);
      requestAnimationFrame(gameLoop);
      return;
    }

    if (gamePhase === 'paused') {
      if (input.isJustPressed(' ') || input.isJustPressed('enter')) gamePhase = 'playing';
      renderer.render(engine.getState(), [], dt, gamePhase);
      requestAnimationFrame(gameLoop);
      return;
    }

    if (gamePhase === 'ended') {
      if (input.isJustPressed(' ') || input.isJustPressed('enter')) restartGame();
      renderer.render(engine.getState(), [], dt, gamePhase);
      requestAnimationFrame(gameLoop);
      return;
    }

    if (input.isJustPressed('escape')) gamePhase = 'paused';

    accumulator += deltaTime;
    while (accumulator >= tickInterval) {
      const state = engine.getState();
      const humanCommand = input.getCommand();
      const aiCommands: PlayerCommand[] = state.skaters.map(skater => {
        if (skater.isHuman) return humanCommand;
        const ai = skater.team === 0 ? riotAI : blitzAI;
        return ai.command(skater, state.ball, state.skaters);
      });
      engine.step(humanCommand, aiCommands);
      processEvents(engine.getEvents());
      accumulator -= tickInterval;
    }

    renderer.render(engine.getState(), [], dt, gamePhase);
    requestAnimationFrame(gameLoop);
  }

  // Start on first key
  window.addEventListener('keydown', function onStart() {
    if (gamePhase === 'start') {
      startGame();
      window.removeEventListener('keydown', onStart);
    }
  });

  requestAnimationFrame(gameLoop);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', main);
} else {
  main();
}
