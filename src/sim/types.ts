export interface Vec2 {
  x: number;
  y: number;
}

export type Team = 0 | 1; // 0 = Riot, 1 = Blitz

export type Role = 'jammer' | 'enforcer' | 'playmaker' | 'blocker' | 'flex';

export interface SkaterState {
  id: number;
  team: Team;
  role: Role;
  pos: Vec2;
  vel: Vec2;
  heading: number; // radians
  hasBall: boolean;
  guardActive: boolean;
  guardTimer: number;
  evadeTimer: number;
  evadeCooldown: number;
  pushCooldown: number;
  boostFuel: number;
  stunned: number; // seconds remaining
  isHuman: boolean;
}

export interface BallState {
  pos: Vec2;
  vel: Vec2;
  carrier: number | null; // skater id, null if loose
  passTarget: number | null;
  passTimer: number;
  dropTimer: number;
}

export interface MatchState {
  phase: 'kickoff' | 'play' | 'goal_pause' | 'overtime' | 'finished';
  clock: number; // seconds remaining
  score: [number, number]; // [riot, blitz]
  pauseTimer: number;
  overtimeClock: number;
  winner: Team | null;
}

export interface PlayerCommand {
  moveDir: Vec2;
  push: boolean;
  evade: boolean;
  pass: boolean;
  boost: boolean;
  brake: boolean;
}

export type GameEvent =
  | { type: 'play' }
  | { type: 'pickup'; id: number }
  | { type: 'pass'; id: number; target: number }
  | { type: 'push'; id: number; victim: number }
  | { type: 'guardBreak'; id: number }
  | { type: 'ballLoose'; id: number }
  | { type: 'goal'; team: Team }
  | { type: 'overtime' }
  | { type: 'finished' }

export interface SimConfig {
  arenaWidth: number;
  arenaHeight: number;
  zoneRadius: number;
  skaterRadius: number;
  ballRadius: number;
  maxSpeed: number;
  acceleration: number;
  friction: number;
  boostMultiplier: number;
  boostFuelMax: number;
  boostFuelRegen: number;
  pushRange: number;
  pushForce: number;
  pushCooldown: number;
  evadeDuration: number;
  evadeCooldown: number;
  guardBreakTime: number;
  stunDuration: number;
  passSpeed: number;
  passDropTime: number;
  pickupRange: number;
  holdToScoreTime: number;
  matchDuration: number;
  overtimeDuration: number;
  winScore: number;
  kickoffFreeze: number;
  goalPause: number;
  tickRate: number;
}