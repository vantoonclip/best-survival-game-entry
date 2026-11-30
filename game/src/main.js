'use strict';
/* EMBERFALL boot + main loop. Fixed 1/60 s steps so the game plays the same
   on any machine; rendering follows the state every animation frame.
   URL params: ?seed= (island seed, default 20261201) and ?shot=day|night|
   build|win (stage a screenshot scene instead of the title screen). */

const STEP = 1 / 60;

function readParams() {
  const q = new URLSearchParams(window.location.search);
  const seedRaw = parseInt(q.get('seed') || '', 10);
  return {
    seed: Number.isFinite(seedRaw) ? seedRaw : 20261201,
    shot: q.get('shot') || '',
  };
}

function boot() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const params = readParams();
  const input = createInput(canvas);
  const audio = createAudio();

  let game = newGame(params.seed);
  if (params.shot) {
    stageShot(game, params.shot);
  }

  // Test and screenshot hooks: state in the open, nothing hidden.
  window.EMBERFALL = {
    version: '3.0.0',
    game: null,
    audio,
    // Advance the rules without rendering (used by headless play-tests).
    step(seconds) {
      const steps = Math.round(seconds / STEP);
      for (let i = 0; i < steps; i++) {
        tickGame(game, STEP, { mx: 0, my: 0, swing: null, craft: null, eat: false, bandage: false }, null);
      }
      return game;
    },
    restart() {
      game = startRun(game);
      return game;
    },
  };
  Object.defineProperty(window.EMBERFALL, 'game', { get() { return game; } });

  function actionsFromInput() {
    const mv = input.moveVector();
    const acts = { mx: mv.mx, my: mv.my, swing: null, craft: null, eat: false, bandage: false };
    const click = input.takeClick();
    if (click) {
      audio.ensure();
      acts.swing = click;
    }
    if (input.wasPressed('Digit1')) acts.craft = 1;
    else if (input.wasPressed('Digit2')) acts.craft = 2;
    else if (input.wasPressed('Digit3')) acts.craft = 3;
    else if (input.wasPressed('Digit4')) acts.craft = 4;
    if (input.wasPressed('KeyE')) acts.eat = true;
    if (input.wasPressed('KeyQ')) acts.bandage = true;
    return acts;
  }

  function screenKeys() {
    if (input.wasPressed('KeyM')) {
      audio.ensure();
      audio.setMuted(!audio.muted);
      game.muted = audio.muted;
    }
    if (input.wasPressed('KeyP') && game.screen === 'play') game.screen = 'pause';
    else if (input.wasPressed('KeyP') && game.screen === 'pause') game.screen = 'play';
    // A click only starts (or restarts) the game on a menu screen — on the
    // play screen the same click must reach the axe swing instead.
    const onMenu = game.screen === 'title' || game.screen === 'win' || game.screen === 'lose';
    if (input.wasPressed('Space') || (onMenu && input.takeClick())) {
      if (onMenu) {
        audio.ensure();
        game = startRun(game);
      }
    }
  }

  let last = performance.now();
  let acc = 0;
  let frames = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;
    screenKeys();
    if (game.screen === 'play') {
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 5) {
        tickGame(game, STEP, actionsFromInput(), audio);
        acc -= STEP;
        n++;
      }
      if (n === 5) acc = 0;
      const lit = game.fires.some((f) => f.fuel > 0);
      audio.update(dt, lit);
    }
    input.endFrame();
    drawGame(ctx, game);
    frames++;
    if (frames === 3) window.__emberfallReady = true;
  }

  requestAnimationFrame(frame);
}

document.addEventListener('DOMContentLoaded', boot);
