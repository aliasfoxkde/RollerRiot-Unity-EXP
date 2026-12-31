import { describe, it, expect } from 'vitest';
import { MatchEngine } from '../../src/sim/engine';
import type { MatchEngineState } from '../../src/sim/engine';
import { makeCommand, aiCommandsFor, expectSameSkaterPositions, makeAiPair } from '../helpers';

/** matchDuration (180s) * tickRate (60fps) — a full match with no early finish. */
const FULL_MATCH_TICKS = 180 * 60;
const DETERMINISM_TICKS = 600; // 10 seconds

/** Run one AI-only match for up to `maxTicks` ticks and return the final state. */
function playAiMatch(seed: number, maxTicks: number): MatchEngineState {
  const engine = new MatchEngine(seed);
  const { riotAI, blitzAI } = makeAiPair(seed);

  for (let tick = 0; tick < maxTicks; tick++) {
    const state = engine.getState();
    engine.step(makeCommand(), aiCommandsFor(state, riotAI, blitzAI));
    if (engine.getState().match.phase === 'finished') break;
  }

  return engine.getState();
}

/**
 * AI match test: runs 6 seeded AI-only matches and verifies:
 * - Total goals >= 12
 * - At most 1 match is 0-0
 */
describe('AI matches', () => {
  it('produces >= 12 total goals in 6 matches', () => {
    let totalGoals = 0;
    let zeroZeroMatches = 0;

    for (let seed = 1; seed <= 6; seed++) {
      const goals = playAiMatch(seed, FULL_MATCH_TICKS).match.score.reduce((sum, n) => sum + n, 0);
      totalGoals += goals;
      if (goals === 0) zeroZeroMatches++;
    }

    expect(totalGoals).toBeGreaterThanOrEqual(12);
    expect(zeroZeroMatches).toBeLessThanOrEqual(1);
  });

  it('is deterministic with same seed', () => {
    const state1 = playAiMatch(42, DETERMINISM_TICKS);
    const state2 = playAiMatch(42, DETERMINISM_TICKS);

    expectSameSkaterPositions(state1, state2);
    expect(state1.match.score[0]).toBe(state2.match.score[0]);
    expect(state1.match.score[1]).toBe(state2.match.score[1]);
  });
});
