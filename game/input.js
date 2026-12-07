// input.js — keyboard and mouse: movement keys, pass, shoot, pause, restart,
// and click-to-pass toward the cursor. All input is local; nothing leaves the page.

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouse: { x: 640, y: 400, clicked: false, clickX: 0, clickY: 0 },
    pausePressed: false,
    restartPressed: false,
    startPressed: false,
  };

  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
  };

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    input.keys.add(e.code);
    if (KEYMAP[e.code]) input.keys.add(KEYMAP[e.code]);
    if (e.code === 'KeyP') input.pausePressed = true;
    if (e.code === 'KeyR') input.restartPressed = true;
    if (e.code === 'Enter') input.startPressed = true;
  }

  function onKeyUp(e) {
    input.keys.delete(e.code);
    if (KEYMAP[e.code]) input.keys.delete(KEYMAP[e.code]);
  }

  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = ((e.clientX - rect.left) / rect.width) * 1280;
    input.mouse.y = ((e.clientY - rect.top) / rect.height) * 800;
  }

  function onMouseDown(e) {
    onMouseMove(e);
    input.mouse.clicked = true;
    input.mouse.clickX = input.mouse.x;
    input.mouse.clickY = input.mouse.y;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  input.moveVector = () => {
    let x = 0;
    let y = 0;
    if (input.keys.has('left')) x -= 1;
    if (input.keys.has('right')) x += 1;
    if (input.keys.has('up')) y -= 1;
    if (input.keys.has('down')) y += 1;
    const len = Math.hypot(x, y) || 1;
    return { x: x / len, y: y / len, active: x !== 0 || y !== 0 };
  };

  input.passPressed = () => input.keys.has('Space') || input.keys.has('KeyX');
  input.shootPressed = () => input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') || input.keys.has('KeyC');

  input.consumeClick = () => {
    if (!input.mouse.clicked) return null;
    input.mouse.clicked = false;
    return { x: input.mouse.clickX, y: input.mouse.clickY };
  };

  input.consume = (flag) => {
    if (!input[flag]) return false;
    input[flag] = false;
    return true;
  };

  return input;
}
