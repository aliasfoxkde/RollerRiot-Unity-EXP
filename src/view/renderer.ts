import type { MatchEngineState } from '../sim/engine';
import type { SkaterState, BallState, GameEvent, MatchState } from '../sim/types';
import { PALETTE } from '../sim/config';
import type { Camera } from './camera';
import { length } from '../sim/math';

/**
 * Canvas 2D renderer with cel-shaded comic-book style.
 * Draws arena, skaters, ball, effects, and full HUD.
 */
export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private canvas: HTMLCanvasElement;
  private scale: number;
  private camera: Camera;
  private particles: Particle[] = [];

  constructor(canvas: HTMLCanvasElement, camera: Camera) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context not available');
    this.ctx = ctx;
    // Scale so arena fills ~90% of the smaller dimension
    // Arena is 30m wide x 50m tall. For 16:9 canvas, height is the constraint.
    this.scale = (canvas.height * 0.9) / 50; // ~12.96 px/m for 720p
    this.camera = camera;
  }

  /** Update the render scale (pixels per meter). */
  setScale(scale: number): void {
    this.scale = scale;
  }

  render(state: MatchEngineState, _events: GameEvent[], dt: number): void {
    const { canvas } = this;
    const { skaters, ball, match, arena } = state;

    // Update particles
    this.updateParticles(dt);

    // Tell camera the visible area in meters so it can clamp to arena
    this.camera.setViewSize(canvas.width / this.scale, canvas.height / this.scale);

    // Clear with stadium background
    this.drawStadiumBackground(canvas.width, canvas.height);

    // Camera transform
    const camPos = this.camera.getPosition();
    const offsetX = canvas.width / 2 - camPos.x * this.scale;
    const offsetY = canvas.height / 2 + camPos.y * this.scale; // Flip Y

    // Draw arena floor with subtle gradient
    this.drawArenaFloor(arena, offsetX, offsetY);

    // Draw zones
    this.drawZone(arena.riotZone, PALETTE.riotPink, offsetX, offsetY);
    this.drawZone(arena.blitzZone, PALETTE.blitzLime, offsetX, offsetY);

    // Draw arena walls with cel-shade outline
    this.drawWalls(arena, offsetX, offsetY);

    // Draw ball trail if moving fast
    if (length(ball.vel) > 5) {
      this.drawBallTrail(ball, offsetX, offsetY);
    }

    // Draw ball
    this.drawBall(ball, offsetX, offsetY);

    // Draw skaters (sorted by y for depth)
    const sortedSkaters = [...skaters].sort((a, b) => a.pos.y - b.pos.y);
    for (const skater of sortedSkaters) {
      this.drawSkater(skater, offsetX, offsetY);
    }

    // Draw particles
    this.drawParticles(offsetX, offsetY);

    // Draw HUD (screen space, no camera transform)
    this.drawHUD(match, state);
  }

  private drawStadiumBackground(width: number, height: number): void {
    const { ctx } = this;

    // Dark gradient background (stadium interior)
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, '#1a1a2e');
    gradient.addColorStop(0.5, '#16213e');
    gradient.addColorStop(1, '#0f0f1a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    // Crowd silhouettes (top and bottom)
    ctx.fillStyle = '#0a0a12';
    const crowdHeight = height * 0.15;

    // Top crowd
    for (let i = 0; i < 40; i++) {
      const x = (i / 40) * width;
      const y = crowdHeight * 0.3 + Math.sin(i * 0.5) * 5;
      const r = 8 + Math.sin(i * 0.7) * 3;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bottom crowd
    for (let i = 0; i < 40; i++) {
      const x = (i / 40) * width;
      const y = height - crowdHeight * 0.3 + Math.sin(i * 0.6) * 5;
      const r = 8 + Math.sin(i * 0.8) * 3;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stadium lights (subtle glow spots)
    ctx.globalAlpha = 0.1;
    const lightPositions = [
      { x: width * 0.2, y: height * 0.1 },
      { x: width * 0.8, y: height * 0.1 },
      { x: width * 0.2, y: height * 0.9 },
      { x: width * 0.8, y: height * 0.9 },
    ];
    for (const light of lightPositions) {
      const lightGradient = ctx.createRadialGradient(light.x, light.y, 0, light.x, light.y, 100);
      lightGradient.addColorStop(0, '#ffffff');
      lightGradient.addColorStop(1, '#ffffff00');
      ctx.fillStyle = lightGradient;
      ctx.beginPath();
      ctx.arc(light.x, light.y, 100, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawArenaFloor(arena: MatchEngineState['arena'], offsetX: number, offsetY: number): void {
    const { ctx } = this;
    const x = offsetX - arena.halfWidth * this.scale;
    const y = offsetY - arena.halfHeight * this.scale;
    const w = arena.width * this.scale;
    const h = arena.height * this.scale;

    // Floor with subtle radial gradient
    const gradient = ctx.createRadialGradient(
      offsetX, offsetY, 0,
      offsetX, offsetY, Math.max(w, h) / 2,
    );
    gradient.addColorStop(0, '#3a3a42');
    gradient.addColorStop(1, PALETTE.floor);
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, w, h);

    // Floor texture (subtle grid pattern)
    ctx.strokeStyle = '#2a2a32';
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.15;
    const gridSize = 2 * this.scale; // 2m grid
    for (let gx = x; gx < x + w; gx += gridSize) {
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx, y + h);
      ctx.stroke();
    }
    for (let gy = y; gy < y + h; gy += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Center line (thicker, more visible)
    ctx.strokeStyle = PALETTE.chalk;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.moveTo(offsetX - arena.halfWidth * this.scale, offsetY);
    ctx.lineTo(offsetX + arena.halfWidth * this.scale, offsetY);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Center circle (double ring)
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(offsetX, offsetY, 3 * this.scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(offsetX, offsetY, 2.8 * this.scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Penalty lines (at 1/3 and 2/3 of arena height)
    ctx.strokeStyle = PALETTE.chalk;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.25;
    const penaltyY1 = offsetY - arena.halfHeight * this.scale * 0.33;
    const penaltyY2 = offsetY + arena.halfHeight * this.scale * 0.33;
    ctx.beginPath();
    ctx.moveTo(x, penaltyY1);
    ctx.lineTo(x + w, penaltyY1);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, penaltyY2);
    ctx.lineTo(x + w, penaltyY2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private drawZone(zone: { x: number; y: number }, color: string, offsetX: number, offsetY: number): void {
    const { ctx } = this;
    const x = offsetX + zone.x * this.scale;
    const y = offsetY - zone.y * this.scale;
    const radius = 6 * this.scale;

    // Zone fill with gradient
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, color + '00');
    ctx.fillStyle = gradient;
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Zone outline
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private drawWalls(arena: MatchEngineState['arena'], offsetX: number, offsetY: number): void {
    const { ctx } = this;
    const x = offsetX - arena.halfWidth * this.scale;
    const y = offsetY - arena.halfHeight * this.scale;
    const w = arena.width * this.scale;
    const h = arena.height * this.scale;

    // Outer wall (thick)
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 6;
    ctx.strokeRect(x, y, w, h);

    // Inner wall highlight
    ctx.strokeStyle = PALETTE.chalk;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.3;
    ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
    ctx.globalAlpha = 1;
  }

  private drawBall(ball: BallState, offsetX: number, offsetY: number): void {
    const { ctx } = this;
    const x = offsetX + ball.pos.x * this.scale;
    const y = offsetY - ball.pos.y * this.scale;
    const radius = 0.25 * this.scale;
    const speed = length(ball.vel);

    // Ball glow (pulsing with speed)
    const pulse = 1 + Math.sin(Date.now() * 0.005) * 0.1;
    const glowRadius = radius * (2 + speed * 0.05) * pulse;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, glowRadius);
    gradient.addColorStop(0, PALETTE.ball);
    gradient.addColorStop(0.5, PALETTE.ball + '80');
    gradient.addColorStop(1, PALETTE.ball + '00');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, glowRadius, 0, Math.PI * 2);
    ctx.fill();

    // Ball shadow
    ctx.fillStyle = '#000000';
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.ellipse(x, y + radius * 0.5, radius * 0.8, radius * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Ball body with gradient
    const bodyGradient = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, 0, x, y, radius);
    bodyGradient.addColorStop(0, '#5ae8ff');
    bodyGradient.addColorStop(1, PALETTE.ball);
    ctx.fillStyle = bodyGradient;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Ball outline
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Ball highlight (specular)
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(x - radius * 0.35, y - radius * 0.35, radius * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Speed lines (when moving fast)
    if (speed > 3) {
      const dir = { x: ball.vel.x / speed, y: ball.vel.y / speed };
      ctx.strokeStyle = PALETTE.ball;
      ctx.lineWidth = 2;
      ctx.globalAlpha = Math.min(0.5, speed * 0.05);
      for (let i = 0; i < 3; i++) {
        const offset = (i - 1) * radius * 0.4;
        const perpX = -dir.y * offset;
        const perpY = dir.x * offset;
        ctx.beginPath();
        ctx.moveTo(x + perpX - dir.x * radius * 2, y + perpY - dir.y * radius * 2);
        ctx.lineTo(x + perpX - dir.x * radius * 4, y + perpY - dir.y * radius * 4);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawBallTrail(ball: BallState, offsetX: number, offsetY: number): void {
    const { ctx } = this;
    const speed = length(ball.vel);
    const trailLength = Math.min(speed * 0.1, 2); // Max 2 meters trail

    if (trailLength < 0.1) return;

    const dir = { x: ball.vel.x / speed, y: ball.vel.y / speed };
    const trailEnd = {
      x: ball.pos.x - dir.x * trailLength,
      y: ball.pos.y - dir.y * trailLength,
    };

    ctx.strokeStyle = PALETTE.ball;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.moveTo(offsetX + ball.pos.x * this.scale, offsetY - ball.pos.y * this.scale);
    ctx.lineTo(offsetX + trailEnd.x * this.scale, offsetY - trailEnd.y * this.scale);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private drawSkater(skater: SkaterState, offsetX: number, offsetY: number): void {
    const { ctx } = this;
    const x = offsetX + skater.pos.x * this.scale;
    const y = offsetY - skater.pos.y * this.scale;
    const radius = 0.5 * this.scale;

    // Shadow (elongated, directional)
    ctx.fillStyle = '#000000';
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.ellipse(x, y + radius * 0.4, radius * 0.9, radius * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Body with team color and gradient
    const bodyColor = skater.team === 0 ? PALETTE.riotPink : PALETTE.blitzLime;
    const bodyGradient = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, 0, x, y, radius);
    bodyGradient.addColorStop(0, bodyColor);
    bodyGradient.addColorStop(1, skater.team === 0 ? '#cc1a6e' : '#8fc41a');
    ctx.fillStyle = bodyGradient;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Cel-shade outline (thick, dark)
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Jersey number (role-based)
    const roleNumbers: Record<string, number> = {
      'jammer': 7,
      'enforcer': 44,
      'playmaker': 10,
      'blocker': 21,
      'flex': 88,
    };
    const number = roleNumbers[skater.role] || 0;
    ctx.fillStyle = PALETTE.chalk;
    ctx.font = `bold ${radius * 0.8}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(number.toString(), x, y);

    // Heading indicator (small triangle)
    const headingLen = radius * 0.6;
    const hx = x + Math.cos(skater.heading) * headingLen;
    const hy = y - Math.sin(skater.heading) * headingLen;
    ctx.strokeStyle = PALETTE.chalk;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Team indicator (helmet stripe for Riot, star for Blitz)
    this.drawTeamIndicator(skater, x, y, radius);

    // Human indicator (glowing ring)
    if (skater.isHuman) {
      ctx.strokeStyle = PALETTE.chalk;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.arc(x, y, radius + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Ball carrier indicator (pulsing ring)
    if (skater.hasBall) {
      const pulse = Math.sin(Date.now() * 0.01) * 0.2 + 0.8;
      ctx.strokeStyle = PALETTE.ball;
      ctx.lineWidth = 2;
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(x, y, radius + 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Guard indicator (shield icon)
    if (skater.guardActive && skater.hasBall) {
      ctx.fillStyle = '#FFD700';
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.arc(x, y - radius - 8, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Stunned indicator (X marks)
    if (skater.stunned > 0) {
      ctx.strokeStyle = '#FF0000';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - radius, y - radius);
      ctx.lineTo(x + radius, y + radius);
      ctx.moveTo(x + radius, y - radius);
      ctx.lineTo(x - radius, y + radius);
      ctx.stroke();
    }

    // Evade indicator (motion blur lines)
    if (skater.evadeTimer > 0) {
      ctx.strokeStyle = PALETTE.chalk;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.5;
      for (let i = 0; i < 3; i++) {
        const angle = (skater.heading - Math.PI / 4 + i * Math.PI / 4);
        const startDist = radius + 5;
        const endDist = radius + 15;
        ctx.beginPath();
        ctx.moveTo(
          x + Math.cos(angle) * startDist,
          y + Math.sin(angle) * startDist,
        );
        ctx.lineTo(
          x + Math.cos(angle) * endDist,
          y + Math.sin(angle) * endDist,
        );
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawTeamIndicator(skater: SkaterState, x: number, y: number, radius: number): void {
    const { ctx } = this;

    if (skater.team === 0) {
      // Riot: helmet stripe
      ctx.strokeStyle = PALETTE.riotDeep;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - radius * 0.6, y - radius * 0.3);
      ctx.lineTo(x + radius * 0.6, y - radius * 0.3);
      ctx.stroke();
    } else {
      // Blitz: star
      ctx.fillStyle = PALETTE.blitzDeep;
      ctx.beginPath();
      const spikes = 5;
      const outerRadius = radius * 0.4;
      const innerRadius = radius * 0.2;
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? outerRadius : innerRadius;
        const angle = (i * Math.PI) / spikes - Math.PI / 2;
        const px = x + Math.cos(angle) * r;
        const py = y + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  private drawHUD(match: MatchState, state: MatchEngineState): void {
    const { ctx, canvas } = this;
    const { score, clock, phase } = match;

    // Score plate (top center) with gradient background
    const plateWidth = 220;
    const plateHeight = 70;
    const plateX = canvas.width / 2 - plateWidth / 2;
    const plateY = 10;

    // Plate background with gradient
    const plateGradient = ctx.createLinearGradient(plateX, plateY, plateX, plateY + plateHeight);
    plateGradient.addColorStop(0, '#1a1a2e');
    plateGradient.addColorStop(1, '#0f0f1a');
    ctx.fillStyle = plateGradient;
    ctx.globalAlpha = 0.9;
    ctx.fillRect(plateX, plateY, plateWidth, plateHeight);
    ctx.globalAlpha = 1;

    // Plate border
    ctx.strokeStyle = PALETTE.chalk;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.3;
    ctx.strokeRect(plateX, plateY, plateWidth, plateHeight);
    ctx.globalAlpha = 1;

    // Team color bars on sides
    ctx.fillStyle = PALETTE.riotPink;
    ctx.fillRect(plateX, plateY, 4, plateHeight);
    ctx.fillStyle = PALETTE.blitzLime;
    ctx.fillRect(plateX + plateWidth - 4, plateY, 4, plateHeight);

    // Score with team colors
    ctx.font = 'bold 32px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    // Riot score (left, pink)
    ctx.fillStyle = PALETTE.riotPink;
    ctx.fillText(score[0].toString(), canvas.width / 2 - 35, plateY + 28);
    
    // Dash (center, white)
    ctx.fillStyle = PALETTE.chalk;
    ctx.fillText('-', canvas.width / 2, plateY + 28);
    
    // Blitz score (right, lime)
    ctx.fillStyle = PALETTE.blitzLime;
    ctx.fillText(score[1].toString(), canvas.width / 2 + 35, plateY + 28);

    // Clock with background
    const minutes = Math.floor(clock / 60);
    const seconds = Math.floor(clock % 60);
    const clockText = `${minutes}:${seconds.toString().padStart(2, '0')}`;
    
    ctx.font = 'bold 20px monospace';
    const clockWidth = ctx.measureText(clockText).width + 20;
    const clockX = canvas.width / 2 - clockWidth / 2;
    const clockY = plateY + 48;
    
    ctx.fillStyle = '#000000';
    ctx.globalAlpha = 0.5;
    ctx.fillRect(clockX, clockY - 12, clockWidth, 24);
    ctx.globalAlpha = 1;
    
    ctx.fillStyle = clock < 30 ? '#ff4444' : PALETTE.chalk;
    ctx.fillText(clockText, canvas.width / 2, clockY);

    // Hold bar (right side, only when holding)
    if (state.hold.team !== null && state.hold.timer > 0) {
      this.drawHoldBar(state.hold.timer, state.hold.team);
    }

    // Boost meter (bottom center)
    const human = state.skaters.find(s => s.isHuman);
    if (human) {
      this.drawBoostMeter(human.boostFuel);
    }

    // Minimap (bottom right)
    this.drawMinimap(state);

    // Role name (bottom left)
    if (human) {
      this.drawRoleName(human.role);
    }

    // Phase banners
    if (phase === 'kickoff') {
      this.drawBanner('KICKOFF', PALETTE.chalk);
    } else if (phase === 'goal_pause') {
      this.drawBanner('GOAL!', PALETTE.ball);
    } else if (phase === 'overtime') {
      this.drawBanner('OVERTIME', '#FFD700');
    } else if (phase === 'finished') {
      const winner = match.winner === 0 ? 'RIOT WINS' : match.winner === 1 ? 'BLITZ WINS' : 'DRAW';
      const color = match.winner === 0 ? PALETTE.riotPink : match.winner === 1 ? PALETTE.blitzLime : PALETTE.chalk;
      this.drawBanner(winner, color);
    }
  }

  private drawHoldBar(timer: number, team: 0 | 1): void {
    const { ctx, canvas } = this;
    const barWidth = 20;
    const barHeight = 200;
    const x = canvas.width - 50;
    const y = canvas.height / 2 - barHeight / 2;

    // Background
    ctx.fillStyle = PALETTE.ink;
    ctx.globalAlpha = 0.7;
    ctx.fillRect(x, y, barWidth, barHeight);
    ctx.globalAlpha = 1;

    // Fill (from bottom)
    const fillHeight = (timer / 2.5) * barHeight; // 2.5s to score
    const fillColor = team === 0 ? PALETTE.riotPink : PALETTE.blitzLime;
    ctx.fillStyle = fillColor;
    ctx.fillRect(x, y + barHeight - fillHeight, barWidth, fillHeight);

    // Outline
    ctx.strokeStyle = PALETTE.chalk;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, barWidth, barHeight);
  }

  private drawBoostMeter(fuel: number): void {
    const { ctx, canvas } = this;
    const meterWidth = 150;
    const meterHeight = 15;
    const x = canvas.width / 2 - meterWidth / 2;
    const y = canvas.height - 40;

    // Background
    ctx.fillStyle = PALETTE.ink;
    ctx.globalAlpha = 0.7;
    ctx.fillRect(x, y, meterWidth, meterHeight);
    ctx.globalAlpha = 1;

    // Fill
    const fillWidth = (fuel / 3) * meterWidth; // Max 3 seconds
    ctx.fillStyle = '#00AAFF';
    ctx.fillRect(x, y, fillWidth, meterHeight);

    // Outline
    ctx.strokeStyle = PALETTE.chalk;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, meterWidth, meterHeight);

    // Label
    ctx.fillStyle = PALETTE.chalk;
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BOOST', canvas.width / 2, y - 10);
  }

  private drawMinimap(state: MatchEngineState): void {
    const { ctx, canvas } = this;
    const { arena, skaters, ball } = state;
    const mapSize = 120;
    const x = canvas.width - mapSize - 20;
    const y = canvas.height - mapSize - 20;

    // Background
    ctx.fillStyle = PALETTE.ink;
    ctx.globalAlpha = 0.7;
    ctx.fillRect(x, y, mapSize, mapSize);
    ctx.globalAlpha = 1;

    // Arena outline
    ctx.strokeStyle = PALETTE.chalk;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, mapSize, mapSize);

    // Scale factor
    const scaleX = mapSize / arena.width;
    const scaleY = mapSize / arena.height;

    // Draw skaters
    for (const skater of skaters) {
      const sx = x + (skater.pos.x + arena.halfWidth) * scaleX;
      const sy = y + (arena.halfHeight - skater.pos.y) * scaleY;
      ctx.fillStyle = skater.team === 0 ? PALETTE.riotPink : PALETTE.blitzLime;
      ctx.beginPath();
      ctx.arc(sx, sy, 3, 0, Math.PI * 2);
      ctx.fill();

      // Human indicator
      if (skater.isHuman) {
        ctx.strokeStyle = PALETTE.chalk;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(sx, sy, 5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Draw ball
    const bx = x + (ball.pos.x + arena.halfWidth) * scaleX;
    const by = y + (arena.halfHeight - ball.pos.y) * scaleY;
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(bx, by, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawRoleName(role: string): void {
    const { ctx, canvas } = this;
    ctx.fillStyle = PALETTE.chalk;
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(role.toUpperCase(), 20, canvas.height - 20);
  }

  private drawBanner(text: string, color: string): void {
    const { ctx, canvas } = this;
    ctx.fillStyle = color;
    ctx.font = 'bold 48px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  }

  // Particle system for effects
  private updateParticles(dt: number): void {
    this.particles = this.particles.filter(p => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 200 * dt; // Gravity
      return p.life > 0;
    });
  }

  private drawParticles(offsetX: number, offsetY: number): void {
    const { ctx } = this;
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.life / p.maxLife;
      ctx.beginPath();
      ctx.arc(offsetX + p.x * this.scale, offsetY - p.y * this.scale, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** Spawn particles at a world position. */
  spawnParticles(pos: { x: number; y: number }, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 50 + Math.random() * 100;
      this.particles.push({
        x: pos.x,
        y: pos.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.5 + Math.random() * 0.5,
        maxLife: 1,
        size: 2 + Math.random() * 3,
        color,
      });
    }
  }
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}