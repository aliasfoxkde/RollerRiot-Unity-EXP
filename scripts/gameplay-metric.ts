/**
 * Gameplay metric: measures AI match quality and game flow.
 * Outputs a single score 0-100. Higher is better.
 * Usage: npx tsx scripts/gameplay-metric.ts
 */
import { MatchEngine } from '../src/sim/engine.js';
import { TeamAI } from '../src/ai/team-ai.js';

interface MetricResult {
  score: number;
  details: Record<string, number>;
}

function measureGameplay(): MetricResult {
  let totalGoals = 0;
  let totalSteps = 0;
  let zeroZeroMatches = 0;
  let longMatches = 0;
  let shortMatches = 0;
  const matchDurations: number[] = [];
  const matchScores: number[] = [];

  // Run 10 AI matches
  for (let match = 0; match < 10; match++) {
    const engine = new MatchEngine(0x5eed + match);
    const riotAI = new TeamAI(0, 0x5eed + match);
    const blitzAI = new TeamAI(1, 0x5eed + match);
    let steps = 0;
    const maxSteps = 60 * 60 * 5; // 5 minutes at 60fps

    while (!engine.getState().match.finished && steps < maxSteps) {
      const state = engine.getState();
      const aiCommands = state.skaters.map(skater => {
        if (skater.isHuman) return { moveDir: { x: 0, y: 0 }, push: false, evade: false, brake: false, boost: false, pass: false };
        const ai = skater.team === 0 ? riotAI : blitzAI;
        return ai.command(skater, state.ball, state.skaters);
      });
      engine.step(
        { moveDir: { x: 0, y: 0 }, push: false, evade: false, brake: false, boost: false, pass: false },
        aiCommands
      );
      steps++;
    }

    const score = engine.getState().match.score;
    const duration = steps / 60; // seconds

    totalGoals += score[0] + score[1];
    totalSteps += steps;
    matchDurations.push(duration);
    matchScores.push(score[0] + score[1]);

    if (score[0] === 0 && score[1] === 0) zeroZeroMatches++;
    if (duration > 180) longMatches++; // > 3 minutes
    if (duration < 60) shortMatches++; // < 1 minute
  }

  // Calculate metrics
  const avgGoals = totalGoals / 10;
  const avgDuration = matchDurations.reduce((a, b) => a + b, 0) / 10;
  const avgScore = matchScores.reduce((a, b) => a + b, 0) / 10;

  // Score components
  // Goals: 0-40 points (avg 4+ goals per match is good)
  const goalScore = Math.min(40, (avgGoals / 4) * 40);

  // Duration: 0-30 points (2-3 minutes is ideal)
  let durationScore = 0;
  if (avgDuration >= 120 && avgDuration <= 180) {
    durationScore = 30; // Perfect range
  } else if (avgDuration >= 90 && avgDuration < 120) {
    durationScore = 20; // Slightly short
  } else if (avgDuration > 180 && avgDuration <= 240) {
    durationScore = 20; // Slightly long
  } else if (avgDuration >= 60 && avgDuration < 90) {
    durationScore = 10; // Too short
  } else if (avgDuration > 240) {
    durationScore = 10; // Too long
  } else {
    durationScore = 0; // Way off
  }

  // Consistency: 0-20 points (no 0-0 matches, reasonable variance)
  let consistencyScore = 20;
  consistencyScore -= zeroZeroMatches * 5; // Penalty for 0-0 matches
  const scoreVariance = Math.sqrt(
    matchScores.reduce((sum, s) => sum + Math.pow(s - avgScore, 2), 0) / 10
  );
  consistencyScore -= Math.min(10, scoreVariance * 2); // Penalty for high variance
  consistencyScore = Math.max(0, consistencyScore);

  // Balance: 0-10 points (both teams scoring)
  let riotGoals = 0, blitzGoals = 0;
  for (let i = 0; i < 10; i++) {
    const testEngine = new MatchEngine(0x5eed + i);
    const riotAI = new TeamAI(0, 0x5eed + i);
    const blitzAI = new TeamAI(1, 0x5eed + i);
    let steps = 0;
    while (!testEngine.getState().match.finished && steps < 60 * 60 * 5) {
      const state = testEngine.getState();
      const aiCommands = state.skaters.map(skater => {
        if (skater.isHuman) return { moveDir: { x: 0, y: 0 }, push: false, evade: false, brake: false, boost: false, pass: false };
        const ai = skater.team === 0 ? riotAI : blitzAI;
        return ai.command(skater, state.ball, state.skaters);
      });
      testEngine.step(
        { moveDir: { x: 0, y: 0 }, push: false, evade: false, brake: false, boost: false, pass: false },
        aiCommands
      );
      steps++;
    }
    riotGoals += testEngine.getState().match.score[0];
    blitzGoals += testEngine.getState().match.score[1];
  }
  const totalTeamGoals = riotGoals + blitzGoals;
  const balanceRatio = totalTeamGoals > 0 
    ? Math.min(riotGoals, blitzGoals) / Math.max(riotGoals, blitzGoals)
    : 0;
  const balanceScore = Math.min(10, balanceRatio * 10);

  const totalScore = Math.round(goalScore + durationScore + consistencyScore + balanceScore);

  return {
    score: totalScore,
    details: {
      goalScore: Math.round(goalScore),
      durationScore: Math.round(durationScore),
      consistencyScore: Math.round(consistencyScore),
      balanceScore: Math.round(balanceScore),
      avgGoals: Math.round(avgGoals * 10) / 10,
      avgDuration: Math.round(avgDuration),
      avgScore: Math.round(avgScore * 10) / 10,
      zeroZeroMatches,
      longMatches,
      shortMatches,
      riotGoals,
      blitzGoals,
      balanceRatio: Math.round(balanceRatio * 100) / 100,
    },
  };
}

const result = measureGameplay();
console.log(`\n=== GAMEPLAY METRIC ===\n`);
console.log(`Score: ${result.score}/100\n`);
console.log(`Breakdown:`);
console.log(`  Goals: ${result.details.goalScore}/40`);
console.log(`  Duration: ${result.details.durationScore}/30`);
console.log(`  Consistency: ${result.details.consistencyScore}/20`);
console.log(`  Balance: ${result.details.balanceScore}/10`);
console.log(`\nDetails:`);
Object.entries(result.details).forEach(([k, v]) => {
  console.log(`  ${k}: ${v}`);
});
console.log(`\nTarget: >= 70/100`);
console.log(`Status: ${result.score >= 70 ? '✅ PASS' : '❌ FAIL'}\n`);

process.exit(result.score >= 70 ? 0 : 1);