// pitch.js — the field itself: geometry, stripes, markings, goals, and drawing.
// Everything is drawn in the canvas's logical 1280x800 space. No assets, no network.

export const PITCH = {
  left: 96,
  top: 128,
  right: 1184,
  bottom: 672,
  goalTop: 330,
  goalBottom: 470,
  goalDepth: 26,
};

export const PITCH_WIDTH = PITCH.right - PITCH.left;
export const PITCH_HEIGHT = PITCH.bottom - PITCH.top;
export const PITCH_CENTER_X = (PITCH.left + PITCH.right) / 2;
export const PITCH_CENTER_Y = (PITCH.top + PITCH.bottom) / 2;

export function clampToPitch(x, y, margin = 0) {
  return {
    x: Math.max(PITCH.left + margin, Math.min(PITCH.right - margin, x)),
    y: Math.max(PITCH.top + margin, Math.min(PITCH.bottom - margin, y)),
  };
}

export function insideGoalMouth(y) {
  return y > PITCH.goalTop && y < PITCH.goalBottom;
}

export function drawPitch(ctx, time) {
  // Surrounding apron (dark green) then the striped grass.
  ctx.fillStyle = '#0d2f1a';
  ctx.fillRect(0, 0, 1280, 800);

  const stripeCount = 11;
  const stripeW = PITCH_WIDTH / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2fa055' : '#27914c';
    ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH_HEIGHT);
  }

  // Subtle mowing sheen that drifts with time.
  const sheen = ctx.createLinearGradient(PITCH.left, 0, PITCH.right, 0);
  const phase = (Math.sin(time * 0.00012) + 1) / 2;
  sheen.addColorStop(0, `rgba(255,255,255,${0.02 + 0.02 * phase})`);
  sheen.addColorStop(1, `rgba(0,0,0,${0.02 + 0.02 * (1 - phase)})`);
  ctx.fillStyle = sheen;
  ctx.fillRect(PITCH.left, PITCH.top, PITCH_WIDTH, PITCH_HEIGHT);

  drawPitchMarkings(ctx);
  drawGoals(ctx);
}

function drawPitchMarkings(ctx) {
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;

  // Boundary.
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH_WIDTH, PITCH_HEIGHT);

  // Halfway line and centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(PITCH_CENTER_X, PITCH.top);
  ctx.lineTo(PITCH_CENTER_X, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CENTER_X, PITCH_CENTER_Y, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CENTER_X, PITCH_CENTER_Y, 5, 0, Math.PI * 2);
  ctx.fill();

  // Penalty areas, six-yard boxes, penalty spots and arcs, both ends.
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? PITCH.left : PITCH.right;
    const dir = -side; // inward
    // Penalty box: 130 deep, 300 tall.
    ctx.strokeRect(
      side < 0 ? x0 : x0 - 130,
      PITCH_CENTER_Y - 150,
      130,
      300,
    );
    // Six-yard box: 55 deep, 170 tall.
    ctx.strokeRect(
      side < 0 ? x0 : x0 - 55,
      PITCH_CENTER_Y - 85,
      55,
      170,
    );
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(x0 + dir * 92, PITCH_CENTER_Y, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty arc.
    ctx.beginPath();
    ctx.arc(
      x0 + dir * 92,
      PITCH_CENTER_Y,
      62,
      side < 0 ? -Math.PI / 3.1 : Math.PI - Math.PI / 3.1,
      side < 0 ? Math.PI / 3.1 : Math.PI + Math.PI / 3.1,
    );
    ctx.stroke();
    // Corner arcs.
    for (const cy of [PITCH.top, PITCH.bottom]) {
      ctx.beginPath();
      ctx.arc(x0, cy, 14, side < 0 ? (cy === PITCH.top ? 0 : -Math.PI / 2) : (cy === PITCH.top ? Math.PI / 2 : Math.PI), side < 0 ? (cy === PITCH.top ? Math.PI / 2 : 0) : (cy === PITCH.top ? Math.PI : Math.PI * 1.5));
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  // Goal frames sit just outside the pitch, left (Comets defend) and right (Falcons defend).
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? PITCH.left - PITCH.goalDepth : PITCH.right;
    // Net: dark mesh block behind the mouth.
    ctx.fillStyle = 'rgba(10, 20, 14, 0.85)';
    ctx.fillRect(x0, PITCH.goalTop, PITCH.goalDepth, PITCH.goalBottom - PITCH.goalTop);
    // Net mesh lines.
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1;
    for (let gx = x0 + 4; gx < x0 + PITCH.goalDepth; gx += 6) {
      ctx.beginPath();
      ctx.moveTo(gx, PITCH.goalTop);
      ctx.lineTo(gx, PITCH.goalBottom);
      ctx.stroke();
    }
    for (let gy = PITCH.goalTop + 6; gy < PITCH.goalBottom; gy += 8) {
      ctx.beginPath();
      ctx.moveTo(x0, gy);
      ctx.lineTo(x0 + PITCH.goalDepth, gy);
      ctx.stroke();
    }
    // Posts and crossbar: bright white, thick.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(side < 0 ? PITCH.left : PITCH.right, PITCH.goalTop);
    ctx.lineTo(x0 + (side < 0 ? 0 : PITCH.goalDepth), PITCH.goalTop);
    ctx.lineTo(x0 + (side < 0 ? 0 : PITCH.goalDepth), PITCH.goalBottom);
    ctx.lineTo(side < 0 ? PITCH.left : PITCH.right, PITCH.goalBottom);
    ctx.stroke();
  }
}
