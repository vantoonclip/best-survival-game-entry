'use strict';
/* EMBERFALL input: keyboard + mouse, kept in one place so the main loop
   only ever reads a tidy snapshot. Edge-triggered keys (craft, eat, pause)
   are consumed once per press, never held down by accident. */

function createInput(canvas) {
  const input = {
    keys: {},
    pressed: {},
    mouseX: CFG.canvasW / 2,
    mouseY: CFG.canvasH / 2,
    clicked: null,
    // Movement vector from WASD / arrow keys, normalised by the caller.
    moveVector() {
      let mx = 0;
      let my = 0;
      if (this.keys.KeyA || this.keys.ArrowLeft) mx -= 1;
      if (this.keys.KeyD || this.keys.ArrowRight) mx += 1;
      if (this.keys.KeyW || this.keys.ArrowUp) my -= 1;
      if (this.keys.KeyS || this.keys.ArrowDown) my += 1;
      return { mx, my };
    },
    // True once for the frame right after the key went down.
    wasPressed(code) {
      return !!this.pressed[code];
    },
    // Take the queued mouse click (world coordinates), if any.
    takeClick() {
      const c = this.clicked;
      this.clicked = null;
      return c;
    },
    // Edge-triggered keys are only good for one frame.
    endFrame() {
      this.pressed = {};
    },
  };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!input.keys[e.code]) input.pressed[e.code] = true;
    input.keys[e.code] = true;
  });
  window.addEventListener('keyup', (e) => {
    input.keys[e.code] = false;
  });
  window.addEventListener('blur', () => {
    input.keys = {};
  });

  function canvasPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CFG.canvasW,
      y: ((e.clientY - rect.top) / rect.height) * CFG.canvasH,
    };
  }
  canvas.addEventListener('mousemove', (e) => {
    const p = canvasPoint(e);
    input.mouseX = p.x;
    input.mouseY = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = canvasPoint(e);
    input.mouseX = p.x;
    input.mouseY = p.y;
    input.clicked = { x: p.x, y: p.y };
  });

  return input;
}
