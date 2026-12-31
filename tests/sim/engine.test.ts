import { describe, it, expect } from 'vitest';
import { MatchEngine } from '../../src/sim/engine';
import { vec2 } from '../../src/sim/math';
import { DEFAULT_CONFIG } from '../../src/sim/config';
import { makeCommand, runThroughKickoff, expectSameSkaterPositions } from '../helpers';

describe('MatchEngine', () => {
  it('creates with 10 skaters', () => {
    const engine = new MatchEngine(12345);
    expect(engine.getState().skaters).toHaveLength(10);
  });

  it('starts in kickoff phase', () => {
    const engine = new MatchEngine(12345);
    expect(engine.getState().match.phase).toBe('kickoff');
  });

  it('transitions to play after kickoff freeze', () => {
    const engine = new MatchEngine(12345);
    runThroughKickoff(engine);
    expect(engine.getState().match.phase).toBe('play');
  });

  it('is deterministic with same seed', () => {
    const engine1 = new MatchEngine(42);
    const engine2 = new MatchEngine(42);
    const command = makeCommand({ moveDir: vec2(1, 0) });

    for (let i = 0; i < 60; i++) {
      engine1.step(command, []);
      engine2.step(command, []);
    }

    expectSameSkaterPositions(engine1.getState(), engine2.getState());
  });

  it('skaters stay in arena bounds', () => {
    const engine = new MatchEngine(12345);
    const command = makeCommand({ moveDir: vec2(1, 1) });

    // Run 600 ticks (10 seconds)
    for (let i = 0; i < 600; i++) {
      engine.step(command, []);
    }

    const hw = DEFAULT_CONFIG.arenaWidth / 2;
    const hh = DEFAULT_CONFIG.arenaHeight / 2;

    for (const skater of engine.getState().skaters) {
      expect(skater.pos.x).toBeGreaterThanOrEqual(-hw);
      expect(skater.pos.x).toBeLessThanOrEqual(hw);
      expect(skater.pos.y).toBeGreaterThanOrEqual(-hh);
      expect(skater.pos.y).toBeLessThanOrEqual(hh);
    }
  });
});
