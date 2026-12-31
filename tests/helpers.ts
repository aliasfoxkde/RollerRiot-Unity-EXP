import { expect } from 'vitest';
import type { MatchEngine, MatchEngineState } from '../src/sim/engine';
import type { PlayerCommand } from '../src/sim/types';
import { TeamAI } from '../src/ai/team-ai';
import { vec2 } from '../src/sim/math';

/**
 * Shared test utilities for the Roller Riot suite.
 *
 * These helpers remove duplication across test files: command construction,
 * kickoff setup, AI command generation, determinism comparison and benchmark
 * timing. They are not test files themselves; vitest only collects files
 * matching the `*.test.ts` pattern under `tests`.
 */

/** Kickoff freeze is 3s at 60fps; cap well above that so a broken engine fails fast. */
const KICKOFF_MAX_TICKS = 600;

/** Build a player command, defaulting to an idle (no-input) command. */
export function makeCommand(overrides: Partial<PlayerCommand> = {}): PlayerCommand {
  return {
    moveDir: overrides.moveDir ?? vec2(0, 0),
    push: overrides.push ?? false,
    evade: overrides.evade ?? false,
    pass: overrides.pass ?? false,
    boost: overrides.boost ?? false,
    brake: overrides.brake ?? false,
  };
}

/** Create the Riot (team 0) and Blitz (team 1) team AIs sharing a seed. */
export function makeAiPair(seed: number): { riotAI: TeamAI; blitzAI: TeamAI } {
  return { riotAI: new TeamAI(0, seed), blitzAI: new TeamAI(1, seed) };
}

/**
 * Step an idle engine through the kickoff freeze until the match reaches the
 * play phase. Returns once `phase === 'play'` (or the safety cap is hit).
 */
export function runThroughKickoff(engine: MatchEngine): void {
  const idle = makeCommand();
  for (let tick = 0; tick < KICKOFF_MAX_TICKS; tick++) {
    engine.step(idle, []);
    if (engine.getState().match.phase === 'play') return;
  }
}

/**
 * Generate a command for every skater. AI skaters are driven by the matching
 * team AI; when a `humanCommand` is supplied the human-controlled skater uses
 * it instead of an AI command.
 */
export function aiCommandsFor(
  state: MatchEngineState,
  riotAI: TeamAI,
  blitzAI: TeamAI,
  humanCommand?: PlayerCommand,
): PlayerCommand[] {
  return state.skaters.map(skater => {
    if (humanCommand !== undefined && skater.isHuman) return humanCommand;
    const ai = skater.team === 0 ? riotAI : blitzAI;
    return ai.command(skater, state.ball, state.skaters);
  });
}

/** Assert two engine states have identical skater positions (determinism). */
export function expectSameSkaterPositions(a: MatchEngineState, b: MatchEngineState): void {
  expect(a.skaters).toHaveLength(b.skaters.length);
  for (let i = 0; i < a.skaters.length; i++) {
    expect(a.skaters[i]!.pos.x).toBe(b.skaters[i]!.pos.x);
    expect(a.skaters[i]!.pos.y).toBe(b.skaters[i]!.pos.y);
  }
}

/** Run `fn` `iterations` times and return the average wall-clock time in ms. */
export function measureAvgMs(iterations: number, fn: () => void): number {
  const start = performance.now();
  for (let i = 0; i < iterations; i++) fn();
  const end = performance.now();
  return (end - start) / iterations;
}

/** Warm up with `warmupIterations` discarded runs, then return the average ms of `measureIterations` runs. */
export function measureAvgMsAfterWarmup(
  warmupIterations: number,
  measureIterations: number,
  fn: () => void,
): number {
  for (let i = 0; i < warmupIterations; i++) fn();
  return measureAvgMs(measureIterations, fn);
}
