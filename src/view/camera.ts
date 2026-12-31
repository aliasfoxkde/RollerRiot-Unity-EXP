import type { Vec2 } from '../sim/types';
import { vec2, scale, add, lerp } from '../sim/math';

/**
 * Smooth chase camera with look-ahead and screen shake.
 * Camera follows the human skater with smoothing and predicts movement.
 */
export class Camera {
  private pos: Vec2;
  private target: Vec2;
  private shakeIntensity = 0;
  private shakeDuration = 0;
  private shakeOffset: Vec2 = vec2(0, 0);
  private smoothFactor = 5; // Higher = snappier follow
  private arenaHalfWidth = 15; // meters
  private arenaHalfHeight = 25; // meters
  private viewHalfWidth = 0; // meters (set by renderer)
  private viewHalfHeight = 0; // meters

  constructor(initialPos: Vec2) {
    this.pos = { ...initialPos };
    this.target = { ...initialPos };
  }

  /** Set the visible area in meters (for clamping camera to arena). */
  setViewSize(widthMeters: number, heightMeters: number): void {
    this.viewHalfWidth = widthMeters / 2;
    this.viewHalfHeight = heightMeters / 2;
  }

  /** Set the camera target (usually the human skater position). */
  setTarget(pos: Vec2, velocity: Vec2): void {
    // Look ahead in movement direction
    const lookAhead = scale(velocity, 0.3);
    this.target = add(pos, lookAhead);
  }

  /** Trigger screen shake. */
  shake(intensity: number, duration: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = Math.max(this.shakeDuration, duration);
  }

  /** Update camera position and shake. */
  update(dt: number): void {
    // Smooth follow
    this.pos.x = lerp(this.pos.x, this.target.x, 1 - Math.exp(-this.smoothFactor * dt));
    this.pos.y = lerp(this.pos.y, this.target.y, 1 - Math.exp(-this.smoothFactor * dt));

    // Clamp camera so arena stays in view
    if (this.viewHalfWidth > 0 && this.viewHalfHeight > 0) {
      const maxX = Math.max(0, this.arenaHalfWidth - this.viewHalfWidth);
      const maxY = Math.max(0, this.arenaHalfHeight - this.viewHalfHeight);
      this.pos.x = Math.max(-maxX, Math.min(maxX, this.pos.x));
      this.pos.y = Math.max(-maxY, Math.min(maxY, this.pos.y));
    }

    // Update shake
    if (this.shakeDuration > 0) {
      this.shakeDuration -= dt;
      const decay = this.shakeDuration > 0 ? 1 : 0;
      this.shakeOffset = vec2(
        (Math.random() * 2 - 1) * this.shakeIntensity * decay,
        (Math.random() * 2 - 1) * this.shakeIntensity * decay,
      );
      if (this.shakeDuration <= 0) {
        this.shakeIntensity = 0;
        this.shakeOffset = vec2(0, 0);
      }
    }
  }

  /** Get the camera position including shake offset. */
  getPosition(): Vec2 {
    return add(this.pos, this.shakeOffset);
  }

  /** Get the raw camera position without shake. */
  getRawPosition(): Vec2 {
    return { ...this.pos };
  }

  /** Snap camera to target instantly (for resets). */
  snapTo(pos: Vec2): void {
    this.pos = { ...pos };
    this.target = { ...pos };
    this.shakeIntensity = 0;
    this.shakeDuration = 0;
    this.shakeOffset = vec2(0, 0);
  }
}