import { PALETTE } from '../sim/config';
import type { MatchEngineState } from '../sim/engine';

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function drawHud(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, state: MatchEngineState, _time: number): void {
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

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

  // Role name bottom-left
  const human = state.skaters.find(s => s.isHuman);
  if (human) {
    ctx.textAlign = 'left';
    ctx.font = 'bold 20px monospace';
    ctx.fillStyle = PALETTE.chalk;
    ctx.fillText(human.role.toUpperCase(), 20, h - 24);

    // Boost bar bottom-centre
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
