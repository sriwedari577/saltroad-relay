// Keyboard + mouse. Held keys are state; one-shot actions queue up for
// the main loop so a tap between frames is never lost. Mouse clicks are
// reported in canvas coordinates; main decides marker vs interact.

export function createInput(canvas, onFirstInput) {
  const held = { up: false, down: false, left: false, right: false, sprint: false };
  const actions = [];
  const clicks = [];
  let started = false;
  const first = () => { if (!started) { started = true; onFirstInput(); return true; } return false; };

  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
    ShiftLeft: 'sprint', ShiftRight: 'sprint',
  };
  const ACTIONS = {
    KeyE: 'interact', KeyM: 'map', KeyH: 'help', KeyP: 'pause',
    KeyR: 'restart', KeyF: 'eat', KeyN: 'mute',
    Digit1: 'buy-food', Digit2: 'repair', Enter: 'confirm', Space: 'confirm',
    Escape: 'close',
  };

  window.addEventListener('keydown', (e) => {
    if (first()) return; // starting key is swallowed, not also an action
    if (KEYMAP[e.code]) { held[KEYMAP[e.code]] = true; e.preventDefault(); }
    else if (ACTIONS[e.code] && !e.repeat) {
      actions.push(ACTIONS[e.code]);
      if (e.code === 'Space') e.preventDefault();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (KEYMAP[e.code]) held[KEYMAP[e.code]] = false;
  });
  window.addEventListener('blur', () => {
    for (const k of Object.keys(held)) held[k] = false;
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (first()) return; // starting click only starts
    const rect = canvas.getBoundingClientRect();
    clicks.push({
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    });
  });

  return {
    held,
    drainActions: () => actions.splice(0, actions.length),
    drainClicks: () => clicks.splice(0, clicks.length),
    // Shot staging drives the same held-key state a player would.
    setHeld(patch) { Object.assign(held, patch); },
    queueAction(name) { actions.push(name); },
  };
}
