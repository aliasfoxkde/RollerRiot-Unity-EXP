import { PALETTE } from '../sim/config';
import type { MatchEngineState } from '../sim/engine';

const HALF_W = 15;
const HALF_L = 25;

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

function drawMinimap(ctx: CanvasRenderingContext2D, w: number, h: number, state: MatchEngineState): void {
  const mw = 120;
  const mh = 180;
  const mx = w - mw - 16;
  const my = h - mh - 16;
  ctx.fillStyle = 'rgba(16,17,22,0.7)';
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = PALETTE.chalk;
  ctx.lineWidth = 1;
  ctx.strokeRect(mx, my, mw, mh);

  const sx = (x: number) => mx + mw / 2 + (x / HALF_W) * (mw / 2 - 6);
  const sy = (y: number) => my + mh / 2 - (y / HALF_L) * (mh / 2 - 6);

  // Zones
  ctx.fillStyle = 'rgba(255,46,145,0.3)';
  ctx.beginPath();
  ctx.arc(sx(0), sy(HALF_L - 6), 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(183,245,43,0.3)';
  ctx.beginPath();
  ctx.arc(sx(0), sy(-(HALF_L - 6)), 10, 0, Math.PI * 2);
  ctx.fill();

  // Skaters
  for (const s of state.skaters) {
    ctx.fillStyle = s.team === 0 ? PALETTE.riotPink : PALETTE.blitzLime;
    ctx.beginPath();
    ctx.arc(sx(s.pos.x), sy(s.pos.y), s.isHuman ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
    if (s.isHuman) {
      ctx.strokeStyle = PALETTE.chalk;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  // Ball
  ctx.fillStyle = PALETTE.ball;
  ctx.beginPath();
  ctx.arc(sx(state.ball.pos.x), sy(state.ball.pos.y), 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawStartScreen(ctx: CanvasRenderingContext2D, w: number, h: number, time: number): void {
  ctx.fillStyle = 'rgba(16,17,22,0.75)';
  ctx.fillRect(0, 0, w, h);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.shadowColor = PALETTE.riotPink;
  ctx.shadowBlur = 30;
  ctx.font = 'bold 72px monospace';
  ctx.fillStyle = PALETTE.riotPink;
  ctx.fillText('ROLLER', w / 2, h / 2 - 60);
  ctx.fillStyle = PALETTE.blitzLime;
  ctx.shadowColor = PALETTE.blitzLime;
  ctx.fillText('RIOT', w / 2, h / 2 + 10);
  ctx.shadowBlur = 0;

  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = PALETTE.chalk;
  ctx.fillText('5v5 ARENA ROLLER DERBY', w / 2, h / 2 + 70);

  const blink = Math.sin(time * 4) > 0;
  if (blink) {
    ctx.font = 'bold 22px monospace';
    ctx.fillStyle = PALETTE.chalk;
    ctx.fillText('PRESS ANY KEY TO START', w / 2, h / 2 + 130);
  }
}

export function drawHud(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  state: MatchEngineState,
  time: number,
  gamePhase: 'start' | 'playing' | 'paused' | 'ended'
): void {
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (gamePhase === 'start') {
    drawStartScreen(ctx, w, h, time);
    return;
  }

  const m = state.match;
  const plateW = 220;
  const plateH = 64;
  const px = (w - plateW) / 2;
  ctx.fillStyle = 'rgba(16,17,22,0.85)';
  ctx.fillRect(px, 12, plateW, plateH);
  ctx.strokeStyle = PALETTE.chalk;
  ctx.lineWidth = 2;
  ctx.strokeRect(px, 12, plateW, plateH);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 34px monospace';
  ctx.fillStyle = PALETTE.riotPink;
  ctx.fillText(String(m.score[0]), px + 45, 40);
  ctx.fillStyle = PALETTE.chalk;
  ctx.fillText('-', px + plateW / 2, 40);
  ctx.fillStyle = PALETTE.blitzLime;
  ctx.fillText(String(m.score[1]), px + plateW - 45, 40);

  ctx.font = 'bold 18px monospace';
  ctx.fillStyle = PALETTE.chalk;
  ctx.fillText(fmtClock(m.phase === 'overtime' ? m.overtimeClock : m.clock), px + plateW / 2, 62);

  const human = state.skaters.find(s => s.isHuman);
  if (human) {
    ctx.textAlign = 'left';
    ctx.font = 'bold 20px monospace';
    ctx.fillStyle = PALETTE.chalk;
    ctx.fillText(human.role.toUpperCase(), 20, h - 24);

    const bw = 200;
    const bh = 14;
    const bx = (w - bw) / 2;
    const by = h - 30;
    ctx.fillStyle = 'rgba(16,17,22,0.7)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = PALETTE.ball;
    ctx.fillRect(bx, by, bw * (human.boostFuel / 3), bh);
    ctx.strokeStyle = PALETTE.chalk;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, bw, bh);
  }

  drawMinimap(ctx, w, h, state);

  if (m.phase === 'kickoff') {
    ctx.textAlign = 'center';
    ctx.font = 'bold 48px monospace';
    ctx.fillStyle = PALETTE.riotPink;
    ctx.fillText('KICKOFF', w / 2, h / 2 - 40);
  } else if (m.phase === 'goal_pause') {
    ctx.textAlign = 'center';
    ctx.font = 'bold 56px monospace';
    ctx.fillStyle = PALETTE.chalk;
    ctx.fillText('GOAL!', w / 2, h / 2 - 40);
  } else if (m.phase === 'finished') {
    ctx.textAlign = 'center';
    ctx.font = 'bold 48px monospace';
    ctx.fillStyle = m.winner === 0 ? PALETTE.riotPink : m.winner === 1 ? PALETTE.blitzLime : PALETTE.chalk;
    const label = m.winner === null ? 'DRAW' : m.winner === 0 ? 'RIOT WINS' : 'BLITZ WINS';
    ctx.fillText(label, w / 2, h / 2 - 40);
  }
}
