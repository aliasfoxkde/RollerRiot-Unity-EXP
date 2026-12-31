#!/usr/bin/env node
/**
 * Dev tool: run AI-only matches and report statistics.
 * Usage: node scripts/ai-match.js [numMatches] [seed]
 */

import { MatchEngine } from '../src/sim/engine.ts';
import { TeamAI } from '../src/ai/team-ai.ts';
import { vec2 } from '../src/sim/math.ts';
import type { PlayerCommand } from '../src/sim/types.ts';

const numMatches = parseInt(process.argv[2] || '6', 10);
const baseSeed = parseInt(process.argv[3] || '1', 10);

console.log(`Running ${numMatches} AI-only matches starting from seed ${baseSeed}...\n`);

let totalGoals = 0;
let zeroZeroMatches = 0;
const results: Array<{ seed: number; score: [number, number]; goals: number }> = [];

for (let i = 0; i < numMatches; i++) {
  const seed = baseSeed + i;
  const engine = new MatchEngine(seed);
  const riotAI = new TeamAI(0, seed);
  const blitzAI = new TeamAI(1, seed);

  const maxTicks = 180 * 60; // 180 seconds at 60fps
  for (let tick = 0; tick < maxTicks; tick++) {
    const state = engine.getState();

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

  results.push({
    seed,
    score: finalState.match.score,
    goals,
  });

  console.log(`Match ${i + 1} (seed ${seed}): ${finalState.match.score[0]} - ${finalState.match.score[1]} (${goals} goals)`);
}

console.log(`\n=== Summary ===`);
console.log(`Total goals: ${totalGoals}`);
console.log(`Average goals per match: ${(totalGoals / numMatches).toFixed(2)}`);
console.log(`0-0 matches: ${zeroZeroMatches}/${numMatches}`);
console.log(`\nTarget: >= 12 total goals, <= 1 zero-zero match`);
console.log(`Status: ${totalGoals >= 12 && zeroZeroMatches <= 1 ? '✓ PASS' : '✗ FAIL'}`);