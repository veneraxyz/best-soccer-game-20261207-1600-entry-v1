// ui.js — everything drawn over the pitch: the scoreboard and clock, the goal
// celebration banner, confetti, the pause card, and the toast line. The scoreboard
// is drawn on canvas so it is visible in every screenshot.

import { TEAMS } from './players.js';

export function formatClock(secondsLeft) {
  const s = Math.max(0, Math.ceil(secondsLeft));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function drawScoreboard(ctx, score, secondsLeft, matchLength, paused) {
  const cx = 640;
  const w = 520;
  const h = 52;
  const x = cx - w / 2;
  const y = 8;

  ctx.fillStyle = 'rgba(4, 16, 9, 0.88)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = '#f5c542';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  // Home side.
  ctx.fillStyle = TEAMS.home.shirt;
  ctx.beginPath();
  ctx.arc(x + 26, y + h / 2, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('COMETS', x + 44, y + h / 2 + 1);

  // Away side.
  ctx.fillStyle = TEAMS.away.shirt;
  ctx.beginPath();
  ctx.arc(x + w - 26, y + h / 2, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.fillText('FALCONS', x + w - 44, y + h / 2 + 1);

  // Score in the middle.
  ctx.font = '900 26px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd60a';
  ctx.fillText(`${score.home}  -  ${score.away}`, cx, y + h / 2 - 8);

  // Clock under the score.
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillStyle = secondsLeft <= 10 ? '#ff5a5a' : '#ffffff';
  ctx.fillText(formatClock(secondsLeft), cx, y + h / 2 + 14);

  if (paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, 1280, 800);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', 640, 380);
    ctx.font = '18px Arial, sans-serif';
    ctx.fillText('Press P to resume — R to restart', 640, 424);
  }
}

export function drawControlsHint(ctx) {
  ctx.font = '13px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('WASD move   •   Space / X pass   •   Shift / C shoot   •   Click pass to cursor   •   P pause', 100, 700 + 44);
}

export function drawGoalBanner(ctx, scorerTeam, progress) {
  // progress 0..1 across the celebration: banner pops in, holds, then lifts away.
  const pop = progress < 0.15 ? progress / 0.15 : progress > 0.8 ? 1 - (progress - 0.8) / 0.2 : 1;
  const scale = 0.7 + 0.3 * pop;
  const alpha = Math.min(1, pop * 1.4);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(640, 330);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(4, 16, 9, 0.82)';
  roundRect(ctx, -260, -58, 520, 116, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffd60a';
  ctx.lineWidth = 4;
  roundRect(ctx, -260, -58, 520, 116, 18);
  ctx.stroke();
  ctx.fillStyle = scorerTeam === 'home' ? '#ff5a5a' : '#5ec8e8';
  ctx.font = '900 64px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', 0, -8);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText(scorerTeam === 'home' ? 'Crimson Comets score!' : 'Azure Falcons score!', 0, 34);
  ctx.restore();
}

export function createConfetti() {
  const colors = ['#ffd60a', '#ff5a5a', '#7ee787', '#8ecae6', '#f8adff', '#ffffff'];
  const pieces = [];
  for (let i = 0; i < 160; i++) {
    pieces.push({
      x: 640 + (Math.random() - 0.5) * 500,
      y: 240 + (Math.random() - 0.5) * 120,
      vx: (Math.random() - 0.5) * 260,
      vy: 40 + Math.random() * 160,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 10,
      color: colors[i % colors.length],
      size: 4 + Math.random() * 5,
    });
  }
  return pieces;
}

export function updateConfetti(pieces, dt) {
  for (const p of pieces) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
    p.rot += p.vr * dt;
  }
  return pieces.filter((p) => p.y < 820);
}

export function drawConfetti(ctx, pieces) {
  for (const p of pieces) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
