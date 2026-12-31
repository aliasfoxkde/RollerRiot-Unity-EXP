import { describe, it, expect } from 'vitest';
import { MatchEngine } from '../../src/sim/engine';
import { TeamAI } from '../../src/ai/team-ai';
import { vec2 } from '../../src/sim/math';
import type { PlayerCommand } from '../../src/sim/types';

/**
 * Performance benchmark: sim step must complete in < 1ms for 10 skaters.
 */
describe('Performance', () => {
  it('sim step completes in < 1ms', () => {
    const engine = new MatchEngine(12345);
    const riotAI = new TeamAI(0, 12345);
    const blitzAI = new TeamAI(1, 12345);

    const humanCommand: PlayerCommand = {
      moveDir: vec2(1, 0),
      push: false,
      evade: false,
      pass: false,
      boost: false,
      brake: false,
    };

    // Warm up
    for (let i = 0; i < 100; i++) {
      const state = engine.getState();
      const aiCommands: PlayerCommand[] = state.skaters.map(skater => {
        if (skater.isHuman) return humanCommand;
        const ai = skater.team === 0 ? riotAI : blitzAI;
        return ai.command(skater, state.ball, state.skaters);
      });
      engine.step(humanCommand, aiCommands);
    }

    // Benchmark: run 1000 steps and measure average time
    const iterations = 1000;
    const start = performance.now();

    for (let i = 0; i < iterations; i++) {
      const state = engine.getState();
      const aiCommands: PlayerCommand[] = state.skaters.map(skater => {
        if (skater.isHuman) return humanCommand;
        const ai = skater.team === 0 ? riotAI : blitzAI;
        return ai.command(skater, state.ball, state.skaters);
      });
      engine.step(humanCommand, aiCommands);
    }

    const end = performance.now();
    const avgTimeMs = (end - start) / iterations;

    // Should be well under 1ms per step
    expect(avgTimeMs).toBeLessThan(1);
  });

  it('AI command generation completes in < 0.5ms', () => {
    const engine = new MatchEngine(12345);
    const riotAI = new TeamAI(0, 12345);
    const blitzAI = new TeamAI(1, 12345);

    // Warm up
    for (let i = 0; i < 100; i++) {
      const state = engine.getState();
      state.skaters.forEach(skater => {
        if (!skater.isHuman) {
          const ai = skater.team === 0 ? riotAI : blitzAI;
          ai.command(skater, state.ball, state.skaters);
        }
      });
    }

    // Benchmark: generate commands for all AI skaters
    const iterations = 1000;
    const start = performance.now();

    for (let i = 0; i < iterations; i++) {
      const state = engine.getState();
      state.skaters.forEach(skater => {
        if (!skater.isHuman) {
          const ai = skater.team === 0 ? riotAI : blitzAI;
          ai.command(skater, state.ball, state.skaters);
        }
      });
    }

    const end = performance.now();
    const avgTimeMs = (end - start) / iterations;

    // Should be well under 0.5ms for 9 AI skaters
    expect(avgTimeMs).toBeLessThan(0.5);
  });
});