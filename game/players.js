// players.js — the footballers: creation, formations, movement, stamina, and drawing.
// Stamina is the depth mechanic: running drains it, standing still restores it, and a tired
// player is slower and shoots weaker — so shaping a move with passes beats chasing the ball.

import { PITCH, PITCH_CENTER_X, PITCH_CENTER_Y, clampToPitch } from './pitch.js';

export const PLAYER_RADIUS = 14;

export const TEAMS = {
  home: { key: 'home', name: 'Crimson Comets', short: 'COM', shirt: '#e63946', trim: '#ffffff', attackDir: 1 },
  away: { key: 'away', name: 'Azure Falcons', short: 'FAL', shirt: '#277da1', trim: '#ffd60a', attackDir: -1 },
};

// 5-a-side formations: [goalkeeper, defender, defender, midfielder, forward]
// Each entry is a home-spot as a fraction of the pitch (0..1 across, 0..1 down),
// mirrored for the away team by flipping x.
const FORMATION = [
  { x: 0.06, y: 0.5, role: 'GK' },
  { x: 0.24, y: 0.26, role: 'DF' },
  { x: 0.24, y: 0.74, role: 'DF' },
  { x: 0.44, y: 0.5, role: 'MF' },
  { x: 0.62, y: 0.5, role: 'FW' },
];

const NAMES_HOME = ['Raka', 'Dimas', 'Bima', 'Arka', 'Sena'];
const NAMES_AWAY = ['Vito', 'Marco', 'Luca', 'Enzo', 'Nico'];

export function createTeam(teamKey, isHome) {
  const team = TEAMS[teamKey];
  return FORMATION.map((spot, i) => {
    const fx = isHome ? spot.x : 1 - spot.x;
    return {
      id: `${teamKey}-${i}`,
      team: teamKey,
      role: spot.role,
      name: isHome ? NAMES_HOME[i] : NAMES_AWAY[i],
      number: i + 1,
      x: PITCH.left + fx * (PITCH.right - PITCH.left),
      y: PITCH.top + spot.y * (PITCH.bottom - PITCH.top),
      vx: 0,
      vy: 0,
      facingX: isHome ? 1 : -1,
      facingY: 0,
      homeX: PITCH.left + fx * (PITCH.right - PITCH.left),
      homeY: PITCH.top + spot.y * (PITCH.bottom - PITCH.top),
      stamina: 100,
      speed: 215,
      controlled: false,
      tackleCooldown: 0,
      passCooldown: 0,
      shootCooldown: 0,
      pressTimer: 0,
    };
  });
}

export function resetTeamPositions(players, kickoffTeam) {
  for (const p of players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.stamina = Math.min(100, p.stamina + 25);
    p.facingX = TEAMS[p.team].attackDir;
    p.facingY = 0;
  }
  // Kickoff shape: the kicking team's forward takes the centre spot.
  const kicker = players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  if (kicker) {
    kicker.x = PITCH_CENTER_X - TEAMS[kickoffTeam].attackDir * 26;
    kicker.y = PITCH_CENTER_Y;
  }
  const partner = players.find((p) => p.team === kickoffTeam && p.role === 'MF');
  if (partner) {
    partner.x = PITCH_CENTER_X + TEAMS[kickoffTeam].attackDir * 30;
    partner.y = PITCH_CENTER_Y;
  }
}

export function movePlayerToward(p, tx, ty, dt, effort = 1) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 3) {
    p.vx *= 0.8;
    p.vy *= 0.8;
    return;
  }
  // Tired legs are slower legs: stamina scales top speed.
  const staminaFactor = 0.55 + 0.45 * (p.stamina / 100);
  const speed = p.speed * staminaFactor * effort;
  p.vx = (dx / dist) * speed;
  p.vy = (dy / dist) * speed;
  p.facingX = dx / dist;
  p.facingY = dy / dist;
}

export function applyPlayerMotion(p, dt) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  const c = clampToPitch(p.x, p.y, PLAYER_RADIUS);
  p.x = c.x;
  p.y = c.y;

  // Stamina: moving drains it, standing still restores it.
  const moving = Math.hypot(p.vx, p.vy) > 30;
  if (moving) p.stamina = Math.max(0, p.stamina - 5.5 * dt);
  else p.stamina = Math.min(100, p.stamina + 13 * dt);

  p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
  p.passCooldown = Math.max(0, p.passCooldown - dt);
  p.shootCooldown = Math.max(0, p.shootCooldown - dt);

  // Friction so players stop crisply when their target is reached.
  p.vx *= 0.86;
  p.vy *= 0.86;
}

export function drawPlayer(ctx, p, isControlled, ballOwner) {
  const team = TEAMS[p.team];
  // Selection ring + stamina arc under the controlled player.
  if (isControlled) {
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS + 6, 0, Math.PI * 2);
    ctx.stroke();
    // Stamina bar.
    const w = 40;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(p.x - w / 2, p.y + PLAYER_RADIUS + 8, w, 5);
    ctx.fillStyle = p.stamina > 45 ? '#7ee787' : p.stamina > 20 ? '#ffd60a' : '#ff5a5a';
    ctx.fillRect(p.x - w / 2, p.y + PLAYER_RADIUS + 8, w * (p.stamina / 100), 5);
  }

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + PLAYER_RADIUS - 2, PLAYER_RADIUS * 0.9, PLAYER_RADIUS * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shirt.
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Facing tick so direction reads at a glance.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + p.facingX * (PLAYER_RADIUS - 2), p.y + p.facingY * (PLAYER_RADIUS - 2));
  ctx.stroke();

  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), p.x, p.y + 0.5);

  // Ball-owner marker.
  if (ballOwner === p) {
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_RADIUS - 12);
    ctx.lineTo(p.x - 5, p.y - PLAYER_RADIUS - 20);
    ctx.lineTo(p.x + 5, p.y - PLAYER_RADIUS - 20);
    ctx.closePath();
    ctx.fill();
  }
}

// Intended-pass cue: a faint dotted lane from the carrier to the teammate the
// pass key would pick, plus a soft ring under that teammate. Drawn under the
// players so it reads as a hint, not a highlight.
export function drawPassTarget(ctx, passer, target) {
  if (!passer || !target) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.setLineDash([2, 9]);
  ctx.beginPath();
  ctx.moveTo(passer.x, passer.y);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(target.x, target.y, PLAYER_RADIUS + 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
