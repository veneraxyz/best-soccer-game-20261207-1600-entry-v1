// ai.js — the brains off the ball: pressing, marking, support runs, shooting.
// The away team (Azure Falcons) is fully AI-driven; the home team's four players
// without the ball are driven by the same routines as support runners.

import { PITCH, PITCH_CENTER_X, PITCH_CENTER_Y, clampToPitch } from './pitch.js';
import { TEAMS, movePlayerToward } from './players.js';
import { kickBall } from './ball.js';

export const DIFFICULTY = {
  amateur: { speed: 0.86, pressCount: 1, shootRange: 300, error: 0.16, reaction: 0.55 },
  pro: { speed: 0.97, pressCount: 2, shootRange: 360, error: 0.1, reaction: 0.4 },
  world: { speed: 1.08, pressCount: 2, shootRange: 420, error: 0.06, reaction: 0.28 },
};

function goalTarget(teamKey) {
  // The goal the team attacks: away attacks the left goal, home the right.
  const gx = teamKey === 'home' ? PITCH.right : PITCH.left;
  return { x: gx, y: PITCH_CENTER_Y };
}

function nearestTo(players, x, y, teamKey) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== teamKey) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function chooseControlledPlayer(players, ball, current) {
  // Control switches to the home player nearest the ball when it is loose or
  // changes feet; keep the current one while they still have it.
  if (ball.owner && ball.owner.team === 'home') return ball.owner;
  if (current && ball.owner === current) return current;
  return nearestTo(players, ball.x, ball.y, 'home');
}

export function updateAiPlayer(p, ctx2d, dt) {
  // ctx2d carries the shared match context: { players, ball, difficulty, onPass, onShoot }.
  const { players, ball, difficulty } = ctx2d;
  const settings = DIFFICULTY[difficulty];
  const myGoal = goalTarget(p.team === 'home' ? 'away' : 'home');
  const attackGoal = goalTarget(p.team);
  const hasBall = ball.owner === p;
  const myTeamHasBall = ball.owner && ball.owner.team === p.team;
  const oppHasBall = ball.owner && ball.owner.team !== p.team;

  if (p.role === 'GK') {
    updateGoalkeeper(p, ball, myGoal, ctx2d, dt);
    return;
  }

  if (hasBall) {
    driveWithBall(p, ball, attackGoal, settings, ctx2d, dt);
    return;
  }

  if (myTeamHasBall) {
    moveToSupportSpot(p, ball, attackGoal, dt);
    return;
  }

  if (oppHasBall) {
    pressOrMark(p, players, ball, settings, dt);
    return;
  }

  // Loose ball: the nearest one or two chase it, the rest hold shape.
  const chasers = players
    .filter((q) => q.team === p.team && q.role !== 'GK')
    .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
  const myRank = chasers.indexOf(p);
  if (myRank < settings.pressCount) {
    movePlayerToward(p, ball.x, ball.y, dt, settings.speed);
  } else {
    movePlayerToward(p, p.homeX, p.homeY, dt, 0.6);
  }
}

function updateGoalkeeper(p, ball, myGoal, ctx2d, dt) {
  // A keeper who catches the ball distributes it upfield after a beat.
  if (ball.owner === p) {
    p.holdTimer = (p.holdTimer || 0) + dt;
    if (p.holdTimer > 0.9) {
      p.holdTimer = 0;
      const mate = bestPassTarget(ctx2d.players, p);
      if (mate) passTo(ctx2d, p, mate);
    }
    return;
  }
  p.holdTimer = 0;
  const targetX = myGoal.x + (p.team === 'home' ? 26 : -26);
  const targetY = PITCH_CENTER_Y + (ball.y - PITCH_CENTER_Y) * 0.32;
  const c = clampToPitch(targetX, targetY, 16);
  movePlayerToward(p, c.x, c.y, dt, 0.9);
}

function driveWithBall(p, ball, attackGoal, settings, ctx2d, dt) {
  const distToGoal = Math.hypot(attackGoal.x - p.x, attackGoal.y - p.y);
  // Shoot when in range and roughly facing the goal.
  if (distToGoal < settings.shootRange && p.shootCooldown <= 0 && Math.random() < dt / settings.reaction) {
    const aimY = PITCH_CENTER_Y + (Math.random() * 2 - 1) * 90;
    const power = 620 + (1 - distToGoal / 500) * 260;
    const staminaFactor = 0.6 + 0.4 * (p.stamina / 100);
    kickBall(ctx2d.ball, attackGoal.x - p.x, aimY - p.y, power * staminaFactor, 240 + Math.random() * 120);
    p.stamina = Math.max(0, p.stamina - 12);
    p.shootCooldown = 1.1;
    ctx2d.onShoot(p);
    return;
  }
  // Otherwise dribble upfield, drifting toward the goal and away from the nearest defender.
  let tx = p.x + (attackGoal.x - p.x) * 0.18;
  let ty = p.y + (attackGoal.y - p.y) * 0.12;
  const nearestFoe = nearestTo(ctx2d.players, p.x, p.y, p.team === 'home' ? 'away' : 'home');
  if (nearestFoe) {
    const d = Math.hypot(nearestFoe.x - p.x, nearestFoe.y - p.y);
    if (d < 70) {
      tx += (p.x - nearestFoe.x) * 0.9;
      ty += (p.y - nearestFoe.y) * 0.9;
    }
  }
  // Sometimes lay it off instead of dribbling into trouble.
  if (Math.random() < dt * 0.25 && p.passCooldown <= 0) {
    const mate = bestPassTarget(ctx2d.players, p);
    if (mate) {
      passTo(ctx2d, p, mate);
      return;
    }
  }
  const c = clampToPitch(tx, ty, 18);
  movePlayerToward(p, c.x, c.y, dt, settings.speed * 0.85);
}

function moveToSupportSpot(p, ball, attackGoal, dt) {
  // Spread out ahead of the ball: a forward pushes up, a defender holds,
  // a midfielder finds the pocket between them. Support runners stay off the
  // direct shooting lane so a shot is never blocked by a teammate.
  const dir = attackGoal.x > PITCH_CENTER_X ? 1 : -1;
  const lane = p.role === 'FW' ? 0.55 : p.role === 'MF' ? 0.34 : 0.14;
  const tx = ball.x + dir * lane * 260 + (p.role === 'DF' ? -dir * 120 : 0);
  const spread = p.role === 'FW' ? 130 : p.role === 'MF' ? -140 : (p.homeY - PITCH_CENTER_Y) * 0.8;
  const ty = ball.y * 0.35 + (PITCH_CENTER_Y + spread) * 0.65;
  const c = clampToPitch(tx, ty, 18);
  movePlayerToward(p, c.x, c.y, dt, 0.62);
}

function pressOrMark(p, players, ball, settings, dt) {
  const carrier = ball.owner;
  const foes = players
    .filter((q) => q.team === p.team && q.role !== 'GK')
    .sort((a, b) => Math.hypot(a.x - carrier.x, a.y - carrier.y) - Math.hypot(b.x - carrier.x, b.y - carrier.y));
  const myRank = foes.indexOf(p);
  if (myRank < settings.pressCount) {
    // Press the carrier, aiming slightly ahead of them to cut the lane.
    movePlayerToward(p, carrier.x + carrier.vx * 0.12, carrier.y + carrier.vy * 0.12, dt, settings.speed);
  } else {
    // Mark space goalside of the carrier.
    const gx = p.team === 'home' ? PITCH.left : PITCH.right;
    const tx = carrier.x + (gx - carrier.x) * 0.35 + (p.homeX - PITCH_CENTER_X) * 0.25;
    const ty = carrier.y + (p.homeY - carrier.y) * 0.4;
    const c = clampToPitch(tx, ty, 18);
    movePlayerToward(p, c.x, c.y, dt, 0.66);
  }
}

export function bestPassTarget(players, passer) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of players) {
    if (mate.team !== passer.team || mate === passer) continue;
    const dist = Math.hypot(mate.x - passer.x, mate.y - passer.y);
    if (dist < 40 || dist > 520) continue;
    // Prefer mates ahead of the ball, in space, and roughly in the passing direction.
    const forward = TEAMS[passer.team].attackDir;
    const progress = (mate.x - passer.x) * forward;
    let score = progress * 0.9 - dist * 0.25;
    const nearestFoe = nearestTo(players, mate.x, mate.y, passer.team === 'home' ? 'away' : 'home');
    if (nearestFoe) score += Math.hypot(nearestFoe.x - mate.x, nearestFoe.y - mate.y) * 0.6;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

export function passTo(ctx2d, passer, target) {
  const { ball } = ctx2d;
  if (!target || passer.passCooldown > 0) return false;
  const dist = Math.hypot(target.x - passer.x, target.y - passer.y);
  const lead = 0.35;
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  const power = Math.min(720, 300 + dist * 1.15);
  kickBall(ball, tx - passer.x, ty - passer.y, power, 30);
  ball.intendedReceiver = target;
  passer.stamina = Math.max(0, passer.stamina - 4);
  passer.passCooldown = 0.7;
  ctx2d.onPass(passer, target);
  return true;
}

export function tryTackle(defender, ball, dt) {
  // A defender close to a dribbling carrier can win it; the roll happens every
  // frame while in contact, so a press usually wins the ball within a second.
  // Both players then take a short cooldown so the ball cannot ping-pong.
  if (!ball.owner || ball.owner.team === defender.team) return false;
  if (defender.tackleCooldown > 0) return false;
  const carrier = ball.owner;
  const d = Math.hypot(carrier.x - defender.x, carrier.y - defender.y);
  if (d < 30 && Math.random() < dt * 2.4) {
    ball.owner = defender;
    ball.lastTouch = defender.team;
    defender.tackleCooldown = 0.9;
    carrier.tackleCooldown = 0.9;
    return true;
  }
  return false;
}
