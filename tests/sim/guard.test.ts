import { describe, it, expect } from 'vitest';
import { MatchEngine } from '../../src/sim/engine';
import { vec2 } from '../../src/sim/math';
import { DEFAULT_CONFIG } from '../../src/sim/config';
import { makeCommand, runThroughKickoff } from '../helpers';

/**
 * Guard mechanics (docs/02-rules.md):
 * - First hit on a ball carrier breaks guard (no stun, ball kept).
 * - Second hit within guardBreakTime knocks the ball loose and stuns.
 * - Evading skaters (evadeTimer > 0) are immune to push.
 * - Gaining the ball grants 0.6s pickup immunity.
 *
 * Each test places a carrier and an attacker by hand, then steps one tick so
 * the push/guard resolution in the engine runs deterministically.
 */

const CARRIER_ID = 0; // Riot (team 0), human-controlled
const ATTACKER_ID = 5; // Blitz (team 1)

interface SetupOptions {
  /** Guard state of the carrier before the hit lands. */
  guardActive?: boolean;
  guardTimer?: number;
}

/**
 * Put the engine in the play phase with a ball carrier at the origin and an
 * attacker 1.1 units behind it (within pushRange 1.2, outside collision range
 * 1.0) facing the carrier.
 */
function setupCarrierAndAttacker(engine: MatchEngine, opts: SetupOptions = {}): void {
  runThroughKickoff(engine);
  const state = engine.getState();

  const carrier = state.skaters[CARRIER_ID]!;
  carrier.pos = vec2(0, 0);
  carrier.vel = vec2(0, 0);
  carrier.hasBall = true;
  carrier.evadeTimer = 0;
  carrier.guardActive = opts.guardActive ?? true;
  carrier.guardTimer = opts.guardTimer ?? 0;

  const attacker = state.skaters[ATTACKER_ID]!;
  attacker.pos = vec2(0, -1.1);
  attacker.vel = vec2(0, 0);
  attacker.heading = Math.PI / 2; // Facing +y, carrier directly in front
  attacker.pushCooldown = 0;

  state.ball.carrier = CARRIER_ID;
  state.ball.pos = vec2(0, 0);
  state.ball.vel = vec2(0, 0);
}

describe('Guard mechanics', () => {
  it('first hit on carrier breaks guard without stun', () => {
    const engine = new MatchEngine(12345);
    setupCarrierAndAttacker(engine);

    engine.step(makeCommand(), []);

    const state = engine.getState();
    const carrier = state.skaters.find(s => s.id === CARRIER_ID)!;

    expect(carrier.guardActive).toBe(false);
    expect(carrier.stunned).toBe(0);
    expect(state.ball.carrier).toBe(CARRIER_ID); // ball kept on first hit
  });

  it('second hit within window knocks ball loose and stuns', () => {
    const engine = new MatchEngine(12345);
    // Guard already broken but still inside the guardBreakTime window.
    setupCarrierAndAttacker(engine, {
      guardActive: false,
      guardTimer: DEFAULT_CONFIG.guardBreakTime,
    });

    engine.step(makeCommand(), []);

    const state = engine.getState();
    const carrier = state.skaters.find(s => s.id === CARRIER_ID)!;

    expect(carrier.stunned).toBeGreaterThan(0);
    expect(state.ball.carrier).toBeNull(); // ball knocked loose
  });

  it('evading skater is immune to push', () => {
    const engine = new MatchEngine(12345);
    setupCarrierAndAttacker(engine);

    // Victim is now evading; the attacker is in range and in front.
    engine.getState().skaters[CARRIER_ID]!.evadeTimer = 0.3;

    engine.step(makeCommand(), []);

    const updatedVictim = engine.getState().skaters.find(s => s.id === CARRIER_ID)!;
    expect(updatedVictim.stunned).toBe(0);
  });

  it('pickup grants 0.6s immunity', () => {
    const engine = new MatchEngine(12345);
    runThroughKickoff(engine);

    // Drop a loose ball right on the human skater so the next tick picks it up.
    const state = engine.getState();
    const skater = state.skaters[CARRIER_ID]!;
    state.ball.carrier = null;
    state.ball.pos = vec2(skater.pos.x, skater.pos.y);
    state.ball.vel = vec2(0, 0);

    engine.step(makeCommand(), []);

    const after = engine.getState();
    expect(after.ball.carrier).toBe(CARRIER_ID);
    const carrier = after.skaters.find(s => s.id === CARRIER_ID)!;
    expect(carrier.evadeTimer).toBeGreaterThan(0);
  });
});
