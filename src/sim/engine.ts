import type { SimConfig, SkaterState, BallState, MatchState, PlayerCommand, GameEvent, Role } from './types';
import { DEFAULT_CONFIG } from './config';
import { createArena, clampToArena, separateSkaters, type ArenaGeometry } from './arena';
import { applyMovement, applyEvade } from './movement';
import { resolvePush, resolveCollision, updateCooldowns } from './collision';
import { updateBall, tryPass } from './ball';
import { createMatchState, updateMatch, scoreGoal } from './match';
import { createHoldState, updateHold, type HoldState } from './scoring';
import { vec2, add, scale, normalize, sub } from './math';
import { Rng } from './rng';

export interface MatchEngineState {
  skaters: SkaterState[];
  ball: BallState;
  match: MatchState;
  hold: HoldState;
  arena: ArenaGeometry;
}

export class MatchEngine {
  private config: SimConfig;
  private state: MatchEngineState;
  private events: GameEvent[] = [];
  private rng: Rng;

  constructor(seed: number, configOverrides?: Partial<SimConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...configOverrides };
    this.rng = new Rng(seed);
    this.state = this.createInitialState();
  }

  private createInitialState(): MatchEngineState {
    const arena = createArena(this.config);
    const skaters = this.createSkaters();
    const ball: BallState = {
      pos: vec2(0, 0),
      vel: vec2(0, 0),
      carrier: null,
      passTarget: null,
      passTimer: 0,
      dropTimer: 0,
    };
    const match = createMatchState(this.config);
    const hold = createHoldState();

    return { skaters, ball, match, hold, arena };
  }

  private createSkaters(): SkaterState[] {
    const skaters: SkaterState[] = [];
    const roles: Role[] = ['jammer', 'enforcer', 'playmaker', 'blocker', 'flex'];
    const hh = this.config.arenaHeight / 2;

    // Riot team (team 0, human) — starts at -y side
    for (let i = 0; i < 5; i++) {
      skaters.push({
        id: i,
        team: 0,
        role: roles[i]!,
        pos: vec2((i - 2) * 3, -hh + 5),
        vel: vec2(0, 0),
        heading: Math.PI / 2, // Facing +y
        hasBall: false,
        guardActive: true,
        guardTimer: 0,
        evadeTimer: 0,
        evadeCooldown: 0,
        pushCooldown: 0,
        boostFuel: this.config.boostFuelMax,
        stunned: 0,
        isHuman: i === 0, // Jammer is human
      });
    }

    // Blitz team (team 1, AI) — starts at +y side
    for (let i = 0; i < 5; i++) {
      skaters.push({
        id: i + 5,
        team: 1,
        role: roles[i]!,
        pos: vec2((i - 2) * 3, hh - 5),
        vel: vec2(0, 0),
        heading: -Math.PI / 2, // Facing -y
        hasBall: false,
        guardActive: true,
        guardTimer: 0,
        evadeTimer: 0,
        evadeCooldown: 0,
        pushCooldown: 0,
        boostFuel: this.config.boostFuelMax,
        stunned: 0,
        isHuman: false,
      });
    }

    return skaters;
  }

  getState(): MatchEngineState {
    return this.state;
  }

  getEvents(): GameEvent[] {
    return [...this.events];
  }

  step(humanCommand: PlayerCommand, aiCommands: PlayerCommand[]): GameEvent[] {
    const dt = 1 / this.config.tickRate;
    this.events = [];

    const { skaters, ball, match, hold, arena } = this.state;

    // Update match state
    const matchResult = updateMatch(match, dt, this.config);
    this.state.match = matchResult.state;
    this.events.push(...matchResult.events);

    // If not in play phase, skip simulation
    if (this.state.match.phase !== 'play') {
      return this.getEvents();
    }

    // Apply commands
    const newSkaters = skaters.map((skater, i) => {
      const command = skater.isHuman ? humanCommand : aiCommands[i] || this.defaultCommand();
      let s = applyMovement(skater, command, dt, this.config);
      s = applyEvade(s, command, dt, this.config);
      s = updateCooldowns(s, dt);
      return s;
    });

    // Update positions
    const movedSkaters = newSkaters.map(s => ({
      ...s,
      pos: add(s.pos, scale(s.vel, dt)),
    }));

    // Separate overlapping skaters
    const positions = movedSkaters.map(s => s.pos);
    const radii = movedSkaters.map(() => this.config.skaterRadius);
    const separated = separateSkaters(positions, radii, this.config);
    const finalSkaters = movedSkaters.map((s, i) => ({
      ...s,
      pos: separated[i]!,
    }));

    // Clamp to arena
    const clampedSkaters = finalSkaters.map(s => {
      const result = clampToArena(s.pos, s.vel, this.config, arena);
      return { ...s, pos: result.pos, vel: result.vel };
    });

    // Resolve collisions
    let resolvedSkaters = clampedSkaters;
    for (let i = 0; i < resolvedSkaters.length; i++) {
      for (let j = i + 1; j < resolvedSkaters.length; j++) {
        const result = resolveCollision(resolvedSkaters[i]!, resolvedSkaters[j]!, this.config);
        resolvedSkaters[i] = result.a;
        resolvedSkaters[j] = result.b;
      }
    }

    // Resolve pushes (with guard mechanics)
    let ballState = ball;
    for (let i = 0; i < resolvedSkaters.length; i++) {
      const attacker = resolvedSkaters[i]!;
      const opponents = resolvedSkaters.filter(s => s.team !== attacker.team);
      const pushResult = resolvePush(attacker, opponents, this.config);
      if (pushResult) {
        resolvedSkaters = resolvedSkaters.map(s => {
          if (s.id === pushResult.skater.id) return pushResult.skater;
          if (s.id === pushResult.victim.id) return pushResult.victim;
          return s;
        });
        this.events.push(pushResult.event);

        // Emit guard break event
        if (pushResult.guardBroken) {
          this.events.push({ type: 'guardBreak', id: pushResult.victim.id });
        }

        // Handle ball knock-loose
        if (pushResult.ballLoose && ballState.carrier === pushResult.victim.id) {
          const victim = pushResult.victim;
          const baseDir = normalize(sub(victim.pos, attacker.pos));
          // Add slight random spread using seeded RNG for determinism
          const spread = (this.rng.next() - 0.5) * 0.5;
          const angle = Math.atan2(baseDir.y, baseDir.x) + spread;
          const knockDir = { x: Math.cos(angle), y: Math.sin(angle) };
          const knockVel = scale(knockDir, this.config.passSpeed * 0.3);
          ballState = {
            ...ballState,
            carrier: null,
            passTarget: null,
            vel: knockVel,
            dropTimer: this.config.passDropTime,
          };
          this.events.push({ type: 'ballLoose', id: victim.id });
        }
      }
    }

    // Handle pass command
    let updatedBall = ballState;
    for (const skater of resolvedSkaters) {
      const command = skater.isHuman ? humanCommand : aiCommands[skater.id] || this.defaultCommand();
      if (command.pass && ballState.carrier === skater.id) {
        const passResult = tryPass(skater, updatedBall, resolvedSkaters, this.config);
        updatedBall = passResult.ball;
        if (passResult.event) {
          this.events.push(passResult.event);
        }
      }
    }

    // Update ball (pickup, intercept, friction)
    const ballResult = updateBall(updatedBall, resolvedSkaters, dt, this.config);
    this.state.ball = ballResult.ball;
    this.events.push(...ballResult.events);

    // Sync hasBall flags and grant pickup immunity
    const pickupEvents = ballResult.events.filter(e => e.type === 'pickup' && e.id >= 0);
    this.state.skaters = resolvedSkaters.map(s => {
      const justPickedUp = pickupEvents.some(e => e.type === 'pickup' && e.id === s.id);
      return {
        ...s,
        hasBall: this.state.ball.carrier === s.id,
        // Gaining the ball gives 0.6s immunity (evade)
        evadeTimer: justPickedUp ? Math.max(s.evadeTimer, 0.6) : s.evadeTimer,
      };
    });

    // Update hold and check for goals
    const holdResult = updateHold(hold, this.state.ball, this.state.skaters, arena, this.config);
    this.state.hold = holdResult.hold;

    if (holdResult.goalTeam !== null) {
      this.state.match = scoreGoal(this.state.match, holdResult.goalTeam, this.config);
      this.events.push({ type: 'goal', team: holdResult.goalTeam });

      // Reset positions after goal
      this.state.skaters = this.createSkaters();
      this.state.ball = {
        pos: vec2(0, 0),
        vel: vec2(0, 0),
        carrier: null,
        passTarget: null,
        passTimer: 0,
        dropTimer: 0,
      };
      this.state.hold = createHoldState();
    }

    return this.getEvents();
  }

  private defaultCommand(): PlayerCommand {
    return {
      moveDir: vec2(0, 0),
      push: false,
      evade: false,
      pass: false,
      boost: false,
      brake: false,
    };
  }
}