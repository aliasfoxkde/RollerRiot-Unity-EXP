import { describe, it, expect } from 'vitest';
import { MatchEngine } from '../../src/sim/engine';
import { vec2 } from '../../src/sim/math';
import { makeCommand, aiCommandsFor, makeAiPair, measureAvgMsAfterWarmup } from '../helpers';

const SEED = 12345;
const WARMUP_ITERATIONS = 100;
const MEASURE_ITERATIONS = 1000;

describe('Performance', () => {
  it('sim step completes in < 1ms', () => {
    const engine = new MatchEngine(SEED);
    const { riotAI, blitzAI } = makeAiPair(SEED);
    const humanCommand = makeCommand({ moveDir: vec2(1, 0) });

    const stepOnce = () => {
      const state = engine.getState();
      engine.step(humanCommand, aiCommandsFor(state, riotAI, blitzAI, humanCommand));
    };

    const avgTimeMs = measureAvgMsAfterWarmup(WARMUP_ITERATIONS, MEASURE_ITERATIONS, stepOnce);
    expect(avgTimeMs).toBeLessThan(1);
  });

  it('AI command generation completes in < 0.5ms', () => {
    const engine = new MatchEngine(SEED);
    const { riotAI, blitzAI } = makeAiPair(SEED);

    const generateOnce = () => {
      const state = engine.getState();
      for (const skater of state.skaters) {
        if (skater.isHuman) continue;
        const ai = skater.team === 0 ? riotAI : blitzAI;
        ai.command(skater, state.ball, state.skaters);
      }
    };

    const avgTimeMs = measureAvgMsAfterWarmup(WARMUP_ITERATIONS, MEASURE_ITERATIONS, generateOnce);
    expect(avgTimeMs).toBeLessThan(0.5);
  });
});
