// ball.js — the ball: physics, dribbling, lofted shots that rise, and drawing.
// The ball has a height (z) so a shot visibly rises; its shadow stays on the grass.

import { PITCH, insideGoalMouth } from './pitch.js';

export const BALL_RADIUS = 8;

export function createBall() {
  return {
    x: 640,
    y: 400,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null, // the Player currently dribbling it, or null when loose
    lastTouch: 'home',
    spin: 0,
    trail: [], // recent positions for the speed streak
  };
}

export function resetBallForKickoff(ball, teamKickingOff) {
  ball.x = 640;
  ball.y = 400;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.lastTouch = teamKickingOff;
  ball.trail.length = 0;
}

export function kickBall(ball, dx, dy, power, loft = 0) {
  const len = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / len) * power;
  ball.vy = (dy / len) * power;
  ball.vz = loft;
  ball.owner = null;
}

export function updateBall(ball, dt) {
  if (ball.owner) {
    // Dribble: the ball rides just ahead of its owner's facing.
    const o = ball.owner;
    ball.x = o.x + o.facingX * 20;
    ball.y = o.y + o.facingY * 20;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.trail.length = 0;
    return 'dribbled';
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) ball.vz -= 900 * dt; // gravity on a lofted ball
  if (ball.z <= 0) {
    ball.z = 0;
    if (ball.vz < -140) ball.vz = -ball.vz * 0.42; // small bounce
    else ball.vz = 0;
  }

  // Rolling friction on the grass; air drag while lofted.
  const friction = ball.z > 2 ? 0.55 : 1.55;
  const drag = Math.exp(-friction * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  if (Math.hypot(ball.vx, ball.vy) < 6) {
    ball.vx = 0;
    ball.vy = 0;
  }
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.02;

  // Speed trail for the "ball reads at speed" look.
  ball.trail.unshift({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 7) ball.trail.pop();

  // Goal check: crosses the line inside the mouth while below the crossbar.
  if (ball.x < PITCH.left - 4 && insideGoalMouth(ball.y) && ball.z < 60) return 'goal-left';
  if (ball.x > PITCH.right + 4 && insideGoalMouth(ball.y) && ball.z < 60) return 'goal-right';

  // Side lines: bounce back in (arena boards keep the game flowing).
  if (ball.y < PITCH.top + BALL_RADIUS) {
    ball.y = PITCH.top + BALL_RADIUS;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y > PITCH.bottom - BALL_RADIUS) {
    ball.y = PITCH.bottom - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  // End lines outside the mouth: bounce back in.
  if (ball.x < PITCH.left + BALL_RADIUS && !insideGoalMouth(ball.y)) {
    ball.x = PITCH.left + BALL_RADIUS;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x > PITCH.right - BALL_RADIUS && !insideGoalMouth(ball.y)) {
    ball.x = PITCH.right - BALL_RADIUS;
    ball.vx = -Math.abs(ball.vx) * 0.55;
  }
  // A ball that clears the bar sails into the net's depth: drop it back in play.
  if (ball.x < PITCH.left - 44) {
    ball.x = PITCH.left - 44;
    ball.vx = Math.abs(ball.vx) * 0.4;
  }
  if (ball.x > PITCH.right + 44) {
    ball.x = PITCH.right + 44;
    ball.vx = -Math.abs(ball.vx) * 0.4;
  }
  return 'live';
}

export function drawBall(ctx, ball) {
  // Speed streak, drawn from the trail.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 260 && ball.trail.length > 2) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.trail[ball.trail.length - 1].x, ball.trail[ball.trail.length - 1].y - ball.trail[ball.trail.length - 1].z);
    ctx.lineTo(ball.x, ball.y - ball.z);
    ctx.stroke();
  }

  // Shadow on the grass (shrinks and fades as the ball rises).
  const shadowScale = Math.max(0.45, 1 - ball.z / 160);
  ctx.fillStyle = `rgba(0,0,0,${0.32 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 3, BALL_RADIUS * shadowScale, BALL_RADIUS * 0.55 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // The ball itself, lifted by its height.
  const by = ball.y - ball.z;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1c1c1c';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Rotating pentagon patch so spin reads at a glance.
  ctx.fillStyle = '#1c1c1c';
  ctx.beginPath();
  ctx.arc(ball.x + Math.cos(ball.spin) * 3.5, by + Math.sin(ball.spin) * 3.5, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x - Math.cos(ball.spin) * 3.5, by - Math.sin(ball.spin) * 3.5, 1.8, 0, Math.PI * 2);
  ctx.fill();
}
