import { describe, it, expect } from 'vitest';
import { MatchEngine } from '../../src/sim/engine';
import { TeamAI } from '../../src/ai/team-ai';
import { vec2 } from '../../src/sim/math';
import type { PlayerCommand } from '../../src/sim/types';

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
      const engine = new MatchEngine(seed);
      const riotAI = new TeamAI(0, seed);
      const blitzAI = new TeamAI(1, seed);

      // Run a full match (180 seconds at 60fps = 10800 ticks)
      const maxTicks = 180 * 60;
      for (let tick = 0; tick < maxTicks; tick++) {
        const state = engine.getState();

        // All skaters use AI
        const aiCommands: PlayerCommand[] = state.skaters.map(skater => {
          const ai = skater.team === 0 ? riotAI : blitzAI;
          return ai.command(skater, state.ball, state.skaters);
        });

        const humanCommand: PlayerCommand = {
          moveDir: vec2(0, 0),
          push: false,
          evade: false,
          pass: false,
          boost: false,
          brake: false,
        };
        engine.step(humanCommand, aiCommands);

        // Check if match finished
        if (state.match.phase === 'finished') {
          break;
        }
      }

      const finalState = engine.getState();
      const goals = finalState.match.score[0] + finalState.match.score[1];
      totalGoals += goals;

      if (goals === 0) {
        zeroZeroMatches++;
      }
    }

    expect(totalGoals).toBeGreaterThanOrEqual(12);
    expect(zeroZeroMatches).toBeLessThanOrEqual(1);
  });

  it('is deterministic with same seed', () => {
    const engine1 = new MatchEngine(42);
    const engine2 = new MatchEngine(42);
    const riotAI1 = new TeamAI(0, 42);
    const riotAI2 = new TeamAI(0, 42);
    const blitzAI1 = new TeamAI(1, 42);
    const blitzAI2 = new TeamAI(1, 42);

    // Run 600 ticks (10 seconds)
    for (let tick = 0; tick < 600; tick++) {
      const state1 = engine1.getState();
      const state2 = engine2.getState();

      const aiCommands1: PlayerCommand[] = state1.skaters.map(skater => {
        const ai = skater.team === 0 ? riotAI1 : blitzAI1;
        return ai.command(skater, state1.ball, state1.skaters);
      });

      const aiCommands2: PlayerCommand[] = state2.skaters.map(skater => {
        const ai = skater.team === 0 ? riotAI2 : blitzAI2;
        return ai.command(skater, state2.ball, state2.skaters);
      });

      engine1.step(aiCommands1[0]!, aiCommands1.slice(1));
      engine2.step(aiCommands2[0]!, aiCommands2.slice(1));
    }

    const state1 = engine1.getState();
    const state2 = engine2.getState();

    // Positions should be identical
    for (let i = 0; i < 10; i++) {
      expect(state1.skaters[i]!.pos.x).toBe(state2.skaters[i]!.pos.x);
      expect(state1.skaters[i]!.pos.y).toBe(state2.skaters[i]!.pos.y);
    }

    // Scores should be identical
    expect(state1.match.score[0]).toBe(state2.match.score[0]);
    expect(state1.match.score[1]).toBe(state2.match.score[1]);
  });
});