import type { SkaterState, BallState, PlayerCommand, Vec2 } from '../sim/types';
import { distance, sub, normalize, scale, add, length } from '../sim/math';
import { vec2 } from '../sim/math';
import { Rng } from '../sim/rng';

/**
 * Team AI: reads sim state, returns commands for AI skaters.
 * Designed to produce active, scoring matches.
 */
export class TeamAI {
  private team: 0 | 1;
  private rng: Rng;

  constructor(team: 0 | 1, seed: number = 12345) {
    this.team = team;
    this.rng = new Rng(seed + team * 1000);
  }

  command(skater: SkaterState, ball: BallState, allSkaters: SkaterState[]): PlayerCommand {
    if (skater.stunned > 0) {
      return this.idle();
    }

    // If carrying ball, move toward enemy zone aggressively
    if (ball.carrier === skater.id) {
      return this.carrierCommand(skater, ball, allSkaters);
    }

    // If ball is loose, chase it (prioritize by distance)
    if (ball.carrier === null) {
      return this.chaseBall(skater, ball, allSkaters);
    }

    // Otherwise, position based on role and ball carrier
    return this.positionCommand(skater, ball, allSkaters);
  }

  private idle(): PlayerCommand {
    return {
      moveDir: vec2(0, 0),
      push: false,
      evade: false,
      pass: false,
      boost: false,
      brake: false,
    };
  }

  private carrierCommand(skater: SkaterState, _ball: BallState, allSkaters: SkaterState[]): PlayerCommand {
    // Move toward enemy zone (team 0 attacks +y, team 1 attacks -y)
    const targetY = this.team === 0 ? 20 : -20;
    const target = vec2(skater.pos.x * 0.3, targetY);

    const dir = normalize(sub(target, skater.pos));
    const dist = distance(skater.pos, target);

    // Check for nearby opponents to push
    const opponents = allSkaters.filter(s => s.team !== this.team && s.stunned <= 0 && s.evadeTimer <= 0);
    let shouldPush = false;
    let nearestOppDist = Infinity;
    for (const opp of opponents) {
      const distToOpp = distance(skater.pos, opp.pos);
      if (distToOpp < 1.5 && skater.pushCooldown <= 0) {
        shouldPush = true;
      }
      nearestOppDist = Math.min(nearestOppDist, distToOpp);
    }

    // Pass if surrounded or if teammate is in better position
    const nearbyOpponents = opponents.filter(o => distance(skater.pos, o.pos) < 3);
    const shouldPass = nearbyOpponents.length >= 2 || (skater.pushCooldown > 0 && nearbyOpponents.length >= 1);

    // Evade if about to be pushed (deterministic via seeded RNG)
    const shouldEvade = nearestOppDist < 1.2 && skater.evadeCooldown <= 0 && this.rng.next() < 0.3;

    return {
      moveDir: dir,
      push: shouldPush,
      evade: shouldEvade,
      pass: shouldPass,
      boost: dist > 8 && skater.boostFuel > 1,
      brake: false,
    };
  }

  private chaseBall(skater: SkaterState, ball: BallState, allSkaters: SkaterState[]): PlayerCommand {
    const dir = normalize(sub(ball.pos, skater.pos));
    const dist = distance(skater.pos, ball.pos);

    // Check if we're closest to ball on our team
    const teammates = allSkaters.filter(s => s.team === skater.team && s.id !== skater.id);
    const isClosest = teammates.every(t => distance(t.pos, ball.pos) >= dist);

    return {
      moveDir: dir,
      push: false,
      evade: false,
      pass: false,
      boost: isClosest && dist > 3 && skater.boostFuel > 1,
      brake: dist < 0.5 && length(skater.vel) > 2,
    };
  }

  private positionCommand(skater: SkaterState, ball: BallState, allSkaters: SkaterState[]): PlayerCommand {
    const carrier = allSkaters.find(s => s.id === ball.carrier);
    if (!carrier) return this.idle();

    let target: Vec2;
    const enemyZoneY = this.team === 0 ? 20 : -20;

    switch (skater.role) {
      case 'jammer':
        // Stay near ball, ready to pick up or support
        target = ball.pos;
        break;

      case 'enforcer':
        // If opponent has ball, guard them aggressively
        // If teammate has ball, push toward enemy zone to clear path
        if (carrier.team !== this.team) {
          target = carrier.pos;
        } else {
          target = vec2(skater.pos.x, enemyZoneY * 0.7);
        }
        break;

      case 'playmaker':
        // Position between ball and enemy zone, ready to receive pass
        target = vec2(
          (ball.pos.x + skater.pos.x) / 2,
          this.team === 0 ? 10 : -10,
        );
        break;

      case 'blocker':
        // Screen for teammate carrier (get between carrier and enemies)
        if (carrier.team === this.team) {
          const dirToEnemy = normalize(sub(vec2(0, enemyZoneY), carrier.pos));
          target = add(carrier.pos, scale(dirToEnemy, -3));
        } else {
          // Opponent has ball: try to intercept or tackle
          target = ball.pos;
        }
        break;

      case 'flex':
      default:
        // Follow the ball, fill gaps
        target = ball.pos;
        break;
    }

    const dir = normalize(sub(target, skater.pos));
    const dist = distance(skater.pos, target);

    // Push opponents if close (especially if they have the ball)
    const opponents = allSkaters.filter(s => s.team !== this.team && s.stunned <= 0 && s.evadeTimer <= 0);
    let shouldPush = false;
    for (const opp of opponents) {
      const distToOpp = distance(skater.pos, opp.pos);
      if (distToOpp < 1.2 && skater.pushCooldown <= 0) {
        shouldPush = true;
        // Extra aggressive if opponent has ball
        if (opp.hasBall) {
          shouldPush = true;
        }
        break;
      }
    }

    // Evade if opponent is about to push us (deterministic via seeded RNG)
    let shouldEvade = false;
    for (const opp of opponents) {
      const distToOpp = distance(skater.pos, opp.pos);
      if (distToOpp < 1.0 && skater.evadeCooldown <= 0 && this.rng.next() < 0.2) {
        shouldEvade = true;
        break;
      }
    }

    return {
      moveDir: dist > 0.5 ? dir : vec2(0, 0),
      push: shouldPush,
      evade: shouldEvade,
      pass: false,
      boost: dist > 6 && skater.boostFuel > 2,
      brake: dist < 1,
    };
  }
}