// main.js — the match itself: state machine, game loop, possession, tackles,
// goals, the clock, and the debug hooks the screenshot script drives.
// This file wires the other modules together; it holds no drawing of its own.

import { drawPitch, PITCH, PITCH_CENTER_X, PITCH_CENTER_Y } from './pitch.js';
import { createBall, resetBallForKickoff, updateBall, drawBall, kickBall } from './ball.js';
import { createTeam, resetTeamPositions, applyPlayerMotion, drawPlayer, drawPassTarget, movePlayerToward, TEAMS } from './players.js';
import { updateAiPlayer, chooseControlledPlayer, bestPassTarget, passTo, tryTackle } from './ai.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createCrowd, updateCrowd, drawCrowd, setCrowdExcitement } from './crowd.js';
import { drawScoreboard, drawControlsHint, drawGoalBanner, createConfetti, updateConfetti, drawConfetti, formatClock } from './ui.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const menuEl = document.getElementById('menu');
const fulltimeEl = document.getElementById('fulltime');
const startBtn = document.getElementById('startBtn');
const againBtn = document.getElementById('againBtn');
const difficultyEl = document.getElementById('difficulty');
const matchLengthEl = document.getElementById('matchLength');
const toastEl = document.getElementById('toast');

const input = createInput(canvas);
const audio = createAudio();
const crowd = createCrowd();

const game = {
  state: 'menu', // menu | playing | goal | fulltime
  paused: false,
  players: [...createTeam('home', true), ...createTeam('away', false)],
  ball: createBall(),
  score: { home: 0, away: 0 },
  clock: 120,
  matchLength: 120,
  difficulty: 'amateur',
  controlled: null,
  goalTimer: 0,
  goalScorer: 'home',
  confetti: [],
  stats: { passes: 0, shots: 0, tackles: 0 },
  prevPass: false,
  prevShoot: false,
  lastTime: 0,
};

game.controlled = game.players.find((p) => p.team === 'home' && p.role === 'MF');

let toastTimer = null;
function toast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
}

function aiContext() {
  return {
    players: game.players,
    ball: game.ball,
    difficulty: game.difficulty,
    onPass: (passer, target) => {
      game.stats.passes++;
      audio.pass();
    },
    onShoot: (shooter) => {
      game.stats.shots++;
      audio.kick(1);
    },
  };
}

function startMatch() {
  game.matchLength = parseInt(matchLengthEl.value, 10) || 120;
  game.difficulty = difficultyEl.value || 'amateur';
  game.score = { home: 0, away: 0 };
  game.clock = game.matchLength;
  game.stats = { passes: 0, shots: 0, tackles: 0 };
  game.confetti = [];
  game.paused = false;
  resetTeamPositions(game.players, 'home');
  resetBallForKickoff(game.ball, 'home');
  game.ball.owner = game.players.find((p) => p.team === 'home' && p.role === 'FW');
  game.state = 'playing';
  menuEl.classList.add('hidden');
  fulltimeEl.classList.add('hidden');
  audio.unlock();
  audio.startCrowdBed();
  audio.whistle(1);
  toast('Kick-off! Comets to start — shape the move.');
}

function endMatch() {
  game.state = 'fulltime';
  toastEl.classList.remove('show');
  clearTimeout(toastTimer);
  audio.whistle(3);
  audio.setCrowdExcitement(game.score.home > game.score.away ? 0.8 : 0.25);
  const home = TEAMS.home.name;
  const away = TEAMS.away.name;
  let title = 'FULL TIME — DRAW';
  let line = 'Honours even at Emberfield Arena.';
  if (game.score.home > game.score.away) {
    title = 'FULL TIME — COMETS WIN!';
    line = `${home} take the Emberfield Cup.`;
  } else if (game.score.away > game.score.home) {
    title = 'FULL TIME — FALCONS WIN';
    line = `${away} steal it at the death. Run it back?`;
  }
  document.getElementById('resultTitle').textContent = title;
  document.getElementById('resultLine').textContent = line;
  document.getElementById('resultScore').innerHTML =
    `${game.score.home}<span class="dash">-</span>${game.score.away}`;
  document.getElementById('resultStats').textContent =
    `Passes ${game.stats.passes} · Shots ${game.stats.shots} · Tackles won ${game.stats.tackles} · ${game.difficulty} · ${formatClock(0)} played`;
  fulltimeEl.classList.remove('hidden');
}

function celebrateGoal(scoringTeam) {
  game.score[scoringTeam]++;
  game.goalScorer = scoringTeam;
  game.state = 'goal';
  game.goalTimer = 3.0;
  game.confetti = createConfetti();
  setCrowdExcitement(crowd, 1);
  audio.goalCheer();
  audio.setCrowdExcitement(1);
  toast(scoringTeam === 'home' ? 'GOAL! Crimson Comets score!' : 'Goal — Azure Falcons score.');
}

function kickoffAfterGoal() {
  const conceding = game.goalScorer === 'home' ? 'away' : 'home';
  resetTeamPositions(game.players, conceding);
  resetBallForKickoff(game.ball, conceding);
  game.ball.owner = game.players.find((p) => p.team === conceding && p.role === 'FW');
  game.state = 'playing';
}

function tryPickup() {
  const ball = game.ball;
  if (ball.owner || ball.z > 26) return;
  let best = null;
  let bestD = Infinity;
  for (const p of game.players) {
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    const reach = ball.intendedReceiver === p ? 30 : 23;
    if (d < reach && d < bestD) {
      best = p;
      bestD = d;
    }
  }
  if (best) {
    ball.owner = best;
    ball.lastTouch = best.team;
    ball.intendedReceiver = null;
    if (best.team === 'home') game.controlled = best;
  }
}

function userShoot() {
  const p = game.controlled;
  const ball = game.ball;
  if (!p || ball.owner !== p || p.shootCooldown > 0) return;
  const goalX = PITCH.right;
  const aimY = PITCH_CENTER_Y + (Math.random() * 2 - 1) * 70;
  const dist = Math.hypot(goalX - p.x, aimY - p.y);
  const power = Math.min(980, 560 + dist * 0.55) * (0.55 + 0.45 * (p.stamina / 100));
  kickBall(ball, goalX - p.x, aimY - p.y, power, 150 + Math.random() * 80);
  p.stamina = Math.max(0, p.stamina - 12);
  p.shootCooldown = 1.0;
  game.stats.shots++;
  audio.kick(1);
}

function userPassToward(tx, ty) {
  const p = game.controlled;
  const ball = game.ball;
  if (!p || ball.owner !== p || p.passCooldown > 0) return;
  // Pick the teammate best aligned with the pass direction.
  const dx = tx - p.x;
  const dy = ty - p.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of game.players) {
    if (mate.team !== 'home' || mate === p) continue;
    const mx = mate.x - p.x;
    const my = mate.y - p.y;
    const dist = Math.hypot(mx, my);
    if (dist < 30 || dist > 560) continue;
    const align = (mx * ux + my * uy) / dist; // 1 = straight at the target
    const score = align * 2 - dist / 400;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (best && bestScore > -0.4) {
    passTo(aiContext(), p, best);
  } else {
    // No mate in that lane: a through ball toward the cursor.
    kickBall(ball, dx, dy, 520, 40);
    p.stamina = Math.max(0, p.stamina - 4);
    p.passCooldown = 0.7;
    game.stats.passes++;
    audio.pass();
  }
}

function userPass() {
  const p = game.controlled;
  const ball = game.ball;
  if (!p || ball.owner !== p) return;
  const target = bestPassTarget(game.players, p);
  if (target) passTo(aiContext(), p, target);
}

function updatePlaying(dt) {
  // Clock.
  game.clock -= dt;
  if (game.clock <= 0) {
    game.clock = 0;
    endMatch();
    return;
  }

  // Control: switch to the home player nearest the ball.
  game.controlled = chooseControlledPlayer(game.players, game.ball, game.controlled);

  // The controlled player answers the keyboard.
  const ctrl = game.controlled;
  if (ctrl && game.ball.owner !== ctrl) {
    // Off the ball, the controlled player still moves by hand.
    const mv = input.moveVector();
    if (mv.active) {
      movePlayerToward(ctrl, ctrl.x + mv.x * 60, ctrl.y + mv.y * 60, dt, 1);
    }
  } else if (ctrl) {
    const mv = input.moveVector();
    if (mv.active) {
      movePlayerToward(ctrl, ctrl.x + mv.x * 60, ctrl.y + mv.y * 60, dt, 1);
    }
  }

  // Edge-triggered pass / shoot.
  const passNow = input.passPressed();
  if (passNow && !game.prevPass) userPass();
  game.prevPass = passNow;
  const shootNow = input.shootPressed();
  if (shootNow && !game.prevShoot) userShoot();
  game.prevShoot = shootNow;

  // Click to pass toward the cursor.
  const click = input.consumeClick();
  if (click) userPassToward(click.x, click.y);

  // AI drives everyone except the controlled player.
  const ctx2d = aiContext();
  for (const p of game.players) {
    if (p === ctrl) continue;
    updateAiPlayer(p, ctx2d, dt);
  }

  // Tackles: the controlled player and AI defenders near the carrier.
  for (const p of game.players) {
    if (game.ball.owner && game.ball.owner.team !== p.team) {
      if (tryTackle(p, game.ball, dt)) {
        if (p.team === 'home') {
          game.stats.tackles++;
          game.controlled = p;
          audio.tackle();
        }
      }
    }
  }

  // Motion + ball.
  for (const p of game.players) applyPlayerMotion(p, dt);
  const result = updateBall(game.ball, dt);
  if (result === 'goal-left') celebrateGoal('away');
  else if (result === 'goal-right') celebrateGoal('home');
  tryPickup();
}

function update(dt, time) {
  updateCrowd(crowd, dt);
  audio.setCrowdExcitement(crowd.excitement);

  if (input.consume('pausePressed') && (game.state === 'playing' || game.paused)) {
    game.paused = !game.paused;
  }
  if (input.consume('restartPressed') && game.state !== 'menu') {
    startMatch();
    return;
  }
  if (input.consume('startPressed') && game.state === 'menu') {
    startMatch();
    return;
  }

  if (game.state === 'playing' && !game.paused) updatePlaying(dt);
  if (game.state === 'goal') {
    game.goalTimer -= dt;
    game.confetti = updateConfetti(game.confetti, dt);
    for (const p of game.players) applyPlayerMotion(p, dt);
    if (game.goalTimer <= 0) kickoffAfterGoal();
  }
}

function render(time) {
  drawPitch(ctx, time);
  drawCrowd(ctx, crowd, time);
  // Intended-pass cue, under the players: only while the controlled player
  // has the ball, pointing at the teammate the pass key would pick.
  if (game.state === 'playing' && game.controlled && game.ball.owner === game.controlled) {
    drawPassTarget(ctx, game.controlled, bestPassTarget(game.players, game.controlled));
  }
  for (const p of game.players) {
    drawPlayer(ctx, p, p === game.controlled && game.state === 'playing', game.ball.owner);
  }
  drawBall(ctx, game.ball);
  if (game.state !== 'menu') {
    drawScoreboard(ctx, game.score, game.clock, game.matchLength, game.paused);
    if (game.state === 'playing') drawControlsHint(ctx);
  }
  if (game.state === 'goal') {
    drawGoalBanner(ctx, game.goalScorer, 1 - game.goalTimer / 3.0);
    drawConfetti(ctx, game.confetti);
  }
}

function frame(time) {
  const dt = Math.min(0.033, Math.max(0.001, (time - game.lastTime) / 1000 || 0.016));
  game.lastTime = time;
  update(dt, time);
  render(time);
  requestAnimationFrame(frame);
}

startBtn.addEventListener('click', () => {
  audio.unlock();
  startMatch();
});
againBtn.addEventListener('click', () => {
  audio.unlock();
  startMatch();
});

// ---- Debug hooks: drive exact scenes for screenshots. The game itself is
// unchanged by these; they only set state the same way play would. ----
window.__soccer = {
  state: () => game.state,
  score: () => ({ ...game.score }),
  ball: () => ({
    x: Math.round(game.ball.x),
    y: Math.round(game.ball.y),
    z: Math.round(game.ball.z),
    owner: game.ball.owner ? game.ball.owner.id : null,
    vx: Math.round(game.ball.vx),
    vy: Math.round(game.ball.vy),
  }),
  start: (difficulty = 'amateur', length = 120) => {
    difficultyEl.value = difficulty;
    matchLengthEl.value = String(length);
    startMatch();
  },
  menu: () => {
    game.state = 'menu';
    menuEl.classList.remove('hidden');
    fulltimeEl.classList.add('hidden');
  },
  midPlay: () => {
    // A realistic mid-play spread: the Comets midfielder carries the ball up
    // the middle while both teams hold their shape. Deterministic, for shots.
    if (game.state !== 'playing') {
      difficultyEl.value = 'amateur';
      matchLengthEl.value = '120';
      startMatch();
    }
    const spots = {
      'home-0': [120, 400], 'home-1': [420, 250], 'home-2': [430, 540],
      'home-3': [620, 380], 'home-4': [760, 300],
      'away-0': [1150, 400], 'away-1': [950, 280], 'away-2': [980, 520],
      'away-3': [830, 360], 'away-4': [700, 470],
    };
    for (const p of game.players) {
      const s = spots[p.id];
      if (s) {
        p.x = s[0];
        p.y = s[1];
        p.vx = 0;
        p.vy = 0;
        p.facingX = TEAMS[p.team].attackDir;
        p.facingY = 0;
      }
    }
    const mf = game.players.find((p) => p.id === 'home-3');
    game.ball.owner = mf;
    game.ball.x = mf.x + 20;
    game.ball.y = mf.y;
    game.ball.z = 0;
    game.controlled = mf;
    game.clock = 105;
    toastEl.classList.remove('show');
    clearTimeout(toastTimer);
  },
  goal: (team = 'home') => {
    celebrateGoal(team);
  },
  shotSetup: () => {
    // A Comets forward receives at the edge of the box and rips a rising shot
    // at the top corner, beating the keeper's reach.
    const fw = game.players.find((p) => p.team === 'home' && p.role === 'FW');
    const gk = game.players.find((p) => p.team === 'away' && p.role === 'GK');
    fw.x = 940;
    fw.y = 400;
    fw.facingX = 1;
    fw.facingY = 0;
    fw.shootCooldown = 0;
    fw.passCooldown = 0;
    fw.stamina = 100;
    game.ball.owner = fw;
    game.ball.x = fw.x + 20;
    game.ball.y = fw.y;
    game.ball.z = 0;
    game.controlled = fw;
    game.clock = 87;
    kickBall(game.ball, PITCH.right - fw.x, 345 - fw.y, 760, 180);
    fw.stamina = Math.max(0, fw.stamina - 12);
    fw.shootCooldown = 1.0;
    game.stats.shots++;
    audio.kick(1);
    // Goalkeeper dives toward the shot.
    if (gk) {
      gk.x = 1150;
      gk.y = 380;
    }
  },
  setClock: (s) => {
    game.clock = s;
  },
  fullTime: (home = 2, away = 1) => {
    game.score = { home, away };
    game.clock = 0;
    endMatch();
  },
};

requestAnimationFrame(frame);
