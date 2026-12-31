#!/usr/bin/env node
/**
 * Dev tool: benchmark sim step performance.
 * Usage: node scripts/bench.js [iterations]
 */

import { MatchEngine } from '../src/sim/engine.ts';
import { TeamAI } from '../src/ai/team-ai.ts';
import { vec2 } from '../src/sim/math.ts';
import type { PlayerCommand } from '../src/sim/types.ts';

const iterations = parseInt(process.argv[2] || '1000', 10);

console.log(`Benchmarking sim step performance (${iterations} iterations)...\n`);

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
console.log('Warming up...');
for (let i = 0; i < 100; i++) {
  const state = engine.getState();
  const aiCommands: PlayerCommand[] = state.skaters.map(skater => {
    if (skater.isHuman) return humanCommand;
    const ai = skater.team === 0 ? riotAI : blitzAI;
    return ai.command(skater, state.ball, state.skaters);
  });
  engine.step(humanCommand, aiCommands);
}

// Benchmark sim step
console.log(`Running ${iterations} sim steps...`);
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
const totalTime = end - start;
const avgTimeMs = totalTime / iterations;

console.log(`\n=== Results ===`);
console.log(`Total time: ${totalTime.toFixed(2)}ms`);
console.log(`Average per step: ${avgTimeMs.toFixed(4)}ms`);
console.log(`Steps per second: ${(1000 / avgTimeMs).toFixed(0)}`);
console.log(`\nTarget: < 1ms per step`);
console.log(`Status: ${avgTimeMs < 1 ? '✓ PASS' : '✗ FAIL'}`);

// Benchmark AI command generation separately
console.log(`\nBenchmarking AI command generation...`);
const aiStart = performance.now();

for (let i = 0; i < iterations; i++) {
  const state = engine.getState();
  state.skaters.forEach(skater => {
    if (!skater.isHuman) {
      const ai = skater.team === 0 ? riotAI : blitzAI;
      ai.command(skater, state.ball, state.skaters);
    }
  });
}

const aiEnd = performance.now();
const aiTotalTime = aiEnd - aiStart;
const aiAvgTimeMs = aiTotalTime / iterations;

console.log(`AI command generation: ${aiAvgTimeMs.toFixed(4)}ms per frame`);
console.log(`Target: < 0.5ms`);
console.log(`Status: ${aiAvgTimeMs < 0.5 ? '✓ PASS' : '✗ FAIL'}`);