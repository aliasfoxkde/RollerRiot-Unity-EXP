import type { SimConfig, SkaterState, GameEvent } from './types';
import { distance, sub, normalize, scale, add } from './math';

export interface PushResult {
  skater: SkaterState;
  victim: SkaterState;
  event: GameEvent;
  /** True when the hit knocked the ball loose (guard broken + carrier hit). */
  ballLoose: boolean;
  /** True when the hit broke the carrier's guard (first hit). */
  guardBroken: boolean;
}

/**
 * Resolve a push from attacker against opponents.
 *
 * Guard rules (docs/02-rules.md):
 * - First hit on a ball carrier breaks guard (no stun, ball kept).
 * - Second hit within guardBreakTime on a carrier knocks the ball loose and stuns.
 * - Without the ball, one hit stuns.
 * - Evading skaters (evadeTimer > 0) are immune.
 */
export function resolvePush(
  attacker: SkaterState,
  victims: SkaterState[],
  config: SimConfig,
): PushResult | null {
  if (attacker.pushCooldown > 0) return null;
  if (attacker.stunned > 0) return null;

  // Find nearest opponent in front and in range
  let nearest: SkaterState | null = null;
  let nearestDist = Infinity;

  for (const victim of victims) {
    if (victim.team === attacker.team) continue;
    if (victim.stunned > 0) continue;
    if (victim.evadeTimer > 0) continue; // Evade immunity

    const dist = distance(attacker.pos, victim.pos);
    if (dist > config.pushRange) continue;

    // Check if victim is in front (within 120 degrees of heading)
    const toVictim = normalize(sub(victim.pos, attacker.pos));
    const heading = { x: Math.cos(attacker.heading), y: Math.sin(attacker.heading) };
    const dotProduct = toVictim.x * heading.x + toVictim.y * heading.y;
    if (dotProduct < -0.5) continue; // Behind us

    if (dist < nearestDist) {
      nearestDist = dist;
      nearest = victim;
    }
  }

  if (!nearest) return null;

  // Apply push force
  const pushDir = normalize(sub(nearest.pos, attacker.pos));
  const pushVel = scale(pushDir, config.pushForce);

  const isCarrier = nearest.hasBall;
  let victim: SkaterState;
  let ballLoose = false;

  if (isCarrier && nearest.guardActive) {
    // First hit on carrier: break guard, no stun, keep ball
    victim = {
      ...nearest,
      vel: add(nearest.vel, pushVel),
      guardActive: false,
      guardTimer: config.guardBreakTime,
    };
  } else if (isCarrier && !nearest.guardActive && nearest.guardTimer > 0) {
    // Second hit within window: knock ball loose + stun
    victim = {
      ...nearest,
      vel: add(nearest.vel, pushVel),
      stunned: config.stunDuration,
      guardTimer: 0,
    };
    ballLoose = true;
  } else {
    // No ball: standard stun
    victim = {
      ...nearest,
      vel: add(nearest.vel, pushVel),
      stunned: config.stunDuration,
    };
  }

  const guardBroken = isCarrier && nearest.guardActive;

  return {
    skater: { ...attacker, pushCooldown: config.pushCooldown },
    victim,
    event: { type: 'push', id: attacker.id, victim: nearest.id },
    ballLoose,
    guardBroken,
  };
}

export function resolveCollision(
  a: SkaterState,
  b: SkaterState,
  config: SimConfig,
): { a: SkaterState; b: SkaterState } {
  const dist = distance(a.pos, b.pos);
  const minDist = config.skaterRadius * 2;

  if (dist >= minDist || dist < 0.001) return { a, b };

  // Elastic collision response
  const normal = normalize(sub(b.pos, a.pos));
  const relVel = sub(b.vel, a.vel);
  const velAlongNormal = relVel.x * normal.x + relVel.y * normal.y;

  if (velAlongNormal > 0) return { a, b }; // Moving apart

  const impulse = velAlongNormal; // Equal mass
  const newAVel = add(a.vel, scale(normal, impulse));
  const newBVel = sub(b.vel, scale(normal, impulse));

  return {
    a: { ...a, vel: newAVel },
    b: { ...b, vel: newBVel },
  };
}

export function updateCooldowns(skater: SkaterState, dt: number): SkaterState {
  const newGuardTimer = Math.max(0, skater.guardTimer - dt);
  return {
    ...skater,
    pushCooldown: Math.max(0, skater.pushCooldown - dt),
    guardTimer: newGuardTimer,
    // Guard regenerates only when timer has fully expired
    guardActive: newGuardTimer <= 0,
  };
}