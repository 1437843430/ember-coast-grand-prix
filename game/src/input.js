// Keyboard driving: arrows / WASD to drive, Space to drift, P pause,
// M mute, R restart, Space / Enter / click to confirm (start, race again).
// Keys are read as a held set every frame; takeActions() drains the
// edge-triggered ones (confirm, pause, mute, restart) once each.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;

const CONFIRM_KEYS = new Set([' ', 'Enter']);
const PAUSE_KEYS = new Set(['p', 'P', 'Escape']);
const MUTE_KEYS = new Set(['m', 'M']);
const RESTART_KEYS = new Set(['r', 'R']);

export function createInput(canvas) {
  const held = new Set();
  let queued = 0;

  function onKeyDown(event) {
    const key = event.key;
    if (CONFIRM_KEYS.has(key)) queued |= ACTION_CONFIRM;
    else if (PAUSE_KEYS.has(key)) queued |= ACTION_PAUSE;
    else if (MUTE_KEYS.has(key)) queued |= ACTION_MUTE;
    else if (RESTART_KEYS.has(key)) queued |= ACTION_RESTART;
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) {
      event.preventDefault();
    }
    held.add(key.length === 1 ? key.toLowerCase() : key);
  }

  function onKeyUp(event) {
    const key = event.key;
    held.delete(key.length === 1 ? key.toLowerCase() : key);
  }

  function onPointerDown() {
    queued |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);

  function down(...keys) {
    return keys.some((k) => held.has(k));
  }

  return {
    /** { throttle 0..1, brake, steer -1..1, drift } for this frame. */
    drive() {
      return {
        throttle: down('ArrowUp', 'w') ? 1 : 0,
        brake: down('ArrowDown', 's'),
        steer: (down('ArrowLeft', 'a') ? -1 : 0) + (down('ArrowRight', 'd') ? 1 : 0),
        drift: down(' '),
      };
    },
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
  };
}
