// Keyboard and pointer input. Held keys give a move vector; one-shot presses (confirm, pause,
// craft, eat, mute) are queued as bit flags and taken once by the loop, so a press between two
// frames is never lost and never counted twice. A pointer click gives a world point to swing at.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CRAFT_FIRE = 4;
export const ACTION_CRAFT_SPIKES = 8;
export const ACTION_COOK = 16;
export const ACTION_BANDAGE = 32;
export const ACTION_EAT = 64;
export const ACTION_MUTE = 128;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target, onSwing) {
  const held = { up: false, down: false, left: false, right: false };
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'Digit1' && !event.repeat) actions |= ACTION_CRAFT_FIRE;
    else if (event.code === 'Digit2' && !event.repeat) actions |= ACTION_CRAFT_SPIKES;
    else if (event.code === 'Digit3' && !event.repeat) actions |= ACTION_COOK;
    else if (event.code === 'Digit4' && !event.repeat) actions |= ACTION_BANDAGE;
    else if (event.code === 'KeyE' && !event.repeat) actions |= ACTION_EAT;
    else if (event.code === 'KeyM' && !event.repeat) actions |= ACTION_MUTE;
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.up = false;
    held.down = false;
    held.left = false;
    held.right = false;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    onSwing(event.clientX - rect.left, event.clientY - rect.top);
  });

  return {
    /** Normalized move vector from the held keys. */
    move() {
      const x = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      const y = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
