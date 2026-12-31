import { MatchEngine } from './sim/engine';
import { TeamAI } from './ai/team-ai';
import { Renderer } from './view/renderer';
import { InputHandler } from './view/input';
import { AudioSystem } from './view/audio';
import { Camera } from './view/camera';
import type { PlayerCommand, GameEvent } from './sim/types';

type GamePhase = 'start' | 'playing' | 'paused' | 'ended';

function main(): void {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  if (!canvas) throw new Error('Canvas element not found');

  // Set canvas size
  canvas.width = 1280;
  canvas.height = 720;

  // Create systems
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

  // Camera initialized after first state read
  let camera: Camera | null = null;
  let renderer: Renderer | null = null;

  // Initialize camera and renderer once we have state
  const initialState = engine.getState();
  const humanSkater = initialState.skaters.find(s => s.isHuman);
  if (humanSkater) {
    camera = new Camera(humanSkater.pos);
    renderer = new Renderer(canvas, camera);
  }

  // Handle window resize — fill window, keep 16:9 internal resolution
  function resizeCanvas(): void {
    const aspect = 16 / 9;
    const windowAspect = window.innerWidth / window.innerHeight;

    if (windowAspect > aspect) {
      canvas.style.height = '100vh';
      canvas.style.width = `${window.innerHeight * aspect}px`;
    } else {
      canvas.style.width = '100vw';
      canvas.style.height = `${window.innerWidth / aspect}px`;
    }
    // Recalculate renderer scale for new canvas size
    if (renderer) {
      renderer.setScale((canvas.height * 0.85) / 50);
    }
  }

  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  // Handle game state transitions
  function startGame(): void {
    gamePhase = 'playing';
    audio.resume();
    audio.whistle();
  }

  function pauseGame(): void {
    gamePhase = 'paused';
  }

  function resumeGame(): void {
    gamePhase = 'playing';
  }

  function endGame(): void {
    gamePhase = 'ended';
    audio.whistle();
  }

  function restartGame(): void {
    // Create new engine with new seed
    const newEngine = new MatchEngine(Date.now() % 100000);
    Object.assign(engine, newEngine);

    // Reset camera
    const state = engine.getState();
    const human = state.skaters.find(s => s.isHuman);
    if (human && camera) {
      camera.snapTo(human.pos);
    }

    gamePhase = 'playing';
    audio.whistle();
  }

  // Process game events for audio and effects
  function processEvents(events: GameEvent[]): void {
    if (!renderer || !camera) return;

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
          camera.shake(3, 0.1);
          break;
        case 'guardBreak':
          audio.guardBreak();
          break;
        case 'ballLoose':
          audio.ballLoose();
          break;
        case 'goal': {
          audio.goal();
          camera.shake(8, 0.3);
          // Spawn celebration particles
          const state = engine.getState();
          const goalTeam = event.team;
          const zone = goalTeam === 0 ? state.arena.riotZone : state.arena.blitzZone;
          const color = goalTeam === 0 ? '#FF2E91' : '#B7F52B';
          renderer.spawnParticles(zone, color, 30);
          break;
        }
        case 'overtime':
          audio.whistle();
          break;
        case 'finished':
          endGame();
          break;
      }
    }
  }

  function gameLoop(currentTime: number): void {
    const deltaTime = currentTime - lastTime;
    lastTime = currentTime;

    if (gamePhase === 'paused') {
      if (input.isJustPressed(' ') || input.isJustPressed('enter')) {
        resumeGame();
      }
      renderer?.render(engine.getState(), [], deltaTime / 1000);
      requestAnimationFrame(gameLoop);
      return;
    }

    if (gamePhase === 'ended') {
      if (input.isJustPressed(' ') || input.isJustPressed('enter')) {
        restartGame();
      }
      renderer?.render(engine.getState(), [], deltaTime / 1000);
      requestAnimationFrame(gameLoop);
      return;
    }

    // Playing phase
    if (input.isJustPressed('escape')) {
      pauseGame();
      requestAnimationFrame(gameLoop);
      return;
    }

    accumulator += deltaTime;

    // Fixed timestep simulation
    while (accumulator >= tickInterval) {
      const state = engine.getState();

      // Get commands
      const humanCommand = input.getCommand();
      const aiCommands: PlayerCommand[] = state.skaters.map(skater => {
        if (skater.isHuman) return humanCommand;
        const ai = skater.team === 0 ? riotAI : blitzAI;
        return ai.command(skater, state.ball, state.skaters);
      });

      // Step simulation
      engine.step(humanCommand, aiCommands);

      // Process events
      const events = engine.getEvents();
      processEvents(events);

      accumulator -= tickInterval;
    }

    // Update camera
    const state = engine.getState();
    const human = state.skaters.find(s => s.isHuman);
    if (human && camera) {
      camera.setTarget(human.pos, human.vel);
      camera.update(deltaTime / 1000);
    }

    // Render
    const events = engine.getEvents();
    renderer?.render(state, events, deltaTime / 1000);

    requestAnimationFrame(gameLoop);
  }

  // Draw start screen
  function drawStartScreen(): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#101116';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Title with glow
    ctx.shadowColor = '#FF2E91';
    ctx.shadowBlur = 20;
    ctx.fillStyle = '#FF2E91';
    ctx.font = 'bold 72px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ROLLER RIOT', canvas.width / 2, canvas.height / 2 - 80);
    ctx.shadowBlur = 0;

    // Subtitle
    ctx.fillStyle = '#B7F52B';
    ctx.font = 'bold 24px monospace';
    ctx.fillText('5v5 ARENA ROLLER DERBY', canvas.width / 2, canvas.height / 2 - 20);

    // Start prompt (pulsing)
    const pulse = Math.sin(Date.now() * 0.005) * 0.3 + 0.7;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#F4F0E8';
    ctx.font = 'bold 28px monospace';
    ctx.fillText('PRESS SPACE TO START', canvas.width / 2, canvas.height / 2 + 40);
    ctx.globalAlpha = 1;

    // Controls
    ctx.fillStyle = '#888';
    ctx.font = '16px monospace';
    ctx.fillText('WASD/Arrows: Move | Space: Push | Shift: Evade', canvas.width / 2, canvas.height / 2 + 100);
    ctx.fillText('E: Pass | Q: Boost | Ctrl: Brake | Esc: Pause', canvas.width / 2, canvas.height / 2 + 125);
  }

  // Start screen loop (separate from game loop)
  function startScreenLoop(): void {
    if (gamePhase !== 'start') return;
    drawStartScreen();
    if (input.isJustPressed(' ') || input.isJustPressed('enter')) {
      startGame();
      requestAnimationFrame(gameLoop);
      return;
    }
    requestAnimationFrame(startScreenLoop);
  }

  startScreenLoop();
}

// Start when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', main);
} else {
  main();
}