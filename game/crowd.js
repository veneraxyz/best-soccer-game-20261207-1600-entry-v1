// crowd.js — the stands around the pitch: thousands of tiny fans, a Mexican wave
// that rolls around the stadium, and a jump-for-joy reaction when a goal goes in.
// The crowd is drawn, not photographed, so it costs no assets.

import { PITCH } from './pitch.js';

const STAND_COLORS = ['#ffd60a', '#ff5a5a', '#7ee787', '#8ecae6', '#f8adff', '#ffffff', '#ffb703', '#90e0ef'];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createCrowd() {
  // One seeded fan per seat: position, colour, phase, and a wave offset.
  const rand = mulberry32(20261207);
  const fans = [];
  const rows = [
    { y: 26, x0: 60, x1: 1220, count: 150 }, // top stand
    { y: 52, x0: 60, x1: 1220, count: 150 },
    { y: 78, x0: 60, x1: 1220, count: 150 },
    { y: 104, x0: 60, x1: 1220, count: 150 },
    { y: 700, x0: 60, x1: 1220, count: 150 }, // bottom stand
    { y: 726, x0: 60, x1: 1220, count: 150 },
    { y: 752, x0: 60, x1: 1220, count: 150 },
    { y: 778, x0: 60, x1: 1220, count: 150 },
  ];
  for (const row of rows) {
    for (let i = 0; i < row.count; i++) {
      const t = i / (row.count - 1);
      fans.push({
        x: row.x0 + (row.x1 - row.x0) * t + (rand() - 0.5) * 4,
        y: row.y + (rand() - 0.5) * 6,
        color: STAND_COLORS[Math.floor(rand() * STAND_COLORS.length)],
        phase: rand() * Math.PI * 2,
        wave: rand(),
        size: 3 + rand() * 2.4,
      });
    }
  }
  // Side stands (narrow, beside the goals).
  for (let i = 0; i < 90; i++) {
    fans.push({
      x: 22 + rand() * 44,
      y: 140 + rand() * 520,
      color: STAND_COLORS[Math.floor(rand() * STAND_COLORS.length)],
      phase: rand() * Math.PI * 2,
      wave: rand(),
      size: 3 + rand() * 2.4,
    });
    fans.push({
      x: 1214 + rand() * 44,
      y: 140 + rand() * 520,
      color: STAND_COLORS[Math.floor(rand() * STAND_COLORS.length)],
      phase: rand() * Math.PI * 2,
      wave: rand(),
      size: 3 + rand() * 2.4,
    });
  }
  return { fans, excitement: 0, waveTime: 0 };
}

export function setCrowdExcitement(crowd, level) {
  crowd.excitement = Math.max(crowd.excitement, level);
}

export function updateCrowd(crowd, dt) {
  crowd.waveTime += dt;
  // Excitement decays back to a calm murmur over a few seconds.
  crowd.excitement = Math.max(0, crowd.excitement - dt * 0.22);
}

export function drawCrowd(ctx, crowd, time) {
  // Stand backdrops: dark terraces with ad boards along the touchlines.
  ctx.fillStyle = '#0a1f12';
  ctx.fillRect(0, 0, 1280, 122);
  ctx.fillRect(0, 682, 1280, 118);
  ctx.fillRect(0, 122, 70, 560);
  ctx.fillRect(1210, 122, 70, 560);

  // Ad boards: bright, invented sponsors of Emberfield Arena.
  const boards = ['EMBERFIELD', 'COMET COLA', 'FALCON AIR', 'VENUS SPORT', 'NOVA BOOTS', 'PITCH PERFECT'];
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  boards.forEach((text, i) => {
    const x = 130 + i * 180;
    ctx.fillStyle = i % 2 === 0 ? '#f5c542' : '#e63946';
    ctx.fillRect(x, 676, 168, 18);
    ctx.fillStyle = i % 2 === 0 ? '#1c1200' : '#ffffff';
    ctx.fillText(text, x + 84, 685);
  });

  // The fans: idle sway, a slow wave rolling around the ground, and a jump
  // when excitement is high — the crowd visibly reacts to a goal.
  const wavePos = (time * 0.00045) % 1;
  for (const fan of crowd.fans) {
    const waveDist = Math.abs(((fan.x / 1280 + fan.wave * 0.1) % 1) - wavePos);
    const waveLift = waveDist < 0.05 ? (1 - waveDist / 0.05) * 7 : 0;
    const jump = crowd.excitement * (6 + 4 * Math.abs(Math.sin(time * 0.012 + fan.phase)));
    const sway = Math.sin(time * 0.002 + fan.phase) * 1.2;
    ctx.fillStyle = fan.color;
    ctx.beginPath();
    ctx.arc(fan.x + sway, fan.y - waveLift - jump, fan.size, 0, Math.PI * 2);
    ctx.fill();
    // Raised arms when the crowd erupts.
    if (crowd.excitement > 0.45) {
      ctx.strokeStyle = fan.color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(fan.x - 3, fan.y - waveLift - jump);
      ctx.lineTo(fan.x - 6, fan.y - waveLift - jump - 7);
      ctx.moveTo(fan.x + 3, fan.y - waveLift - jump);
      ctx.lineTo(fan.x + 6, fan.y - waveLift - jump - 7);
      ctx.stroke();
    }
  }

  // Floodlight glow at the corners.
  ctx.fillStyle = 'rgba(255,255,220,0.05)';
  ctx.beginPath();
  ctx.arc(60, 60, 90, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(1220, 60, 90, 0, Math.PI * 2);
  ctx.fill();
}
