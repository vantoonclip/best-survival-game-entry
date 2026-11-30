// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between five screens: title, play, paused, win and game over.
//
// ?seed=N fixes the island. ?shot=day|night|build|win (with &seed=N) stages that scene instead
// of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP, VIEW, WORLD } from './config.js';
import { createRandom } from './random.js';
import {
  ACT_BANDAGE, ACT_COOK, ACT_EAT, ACT_FIRE, ACT_SPIKES,
  createWorld, EVENT_CHOP, EVENT_CRAFT, EVENT_EAT, EVENT_HIT, EVENT_OVER, EVENT_PICKUP, EVENT_WIN, EVENT_WOLF_DIE,
} from './world.js';
import {
  ACTION_BANDAGE, ACTION_CONFIRM, ACTION_COOK, ACTION_CRAFT_FIRE, ACTION_CRAFT_SPIKES, ACTION_EAT, ACTION_MUTE, ACTION_PAUSE, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

// Exposed for play-testing: window.__emberfall.world.state is the live game.
window.__emberfall = { world, seed };

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, readBest(), performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let pendingClick = null;
  let spaceSwing = false;
  let pendingActs = 0;
  const input = createInput(canvas, (sx, sy) => {
    const rect = canvas.getBoundingClientRect();
    pendingClick = { sx, sy, rectWidth: rect.width, rectHeight: rect.height };
  });
  // Space during play swings the axe toward the facing direction.
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' && !event.repeat && screen === SCREEN_PLAY) spaceSwing = true;
  });
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  /** The last click (or space swing) as a world point, or null. */
  function swingWorld() {
    const state = world.state;
    const camX = Math.max(0, Math.min(WORLD.width - VIEW.width, state.player.x - VIEW.width / 2));
    const camY = Math.max(0, Math.min(WORLD.height - VIEW.height, state.player.y - VIEW.height / 2));
    if (spaceSwing) {
      spaceSwing = false;
      const p = state.player;
      return { x: p.x + p.faceX * 80, y: p.y + p.faceY * 80 };
    }
    if (pendingClick === null) return null;
    const view = renderer.view;
    const ratio = canvas.width / pendingClick.rectWidth;
    const lx = (pendingClick.sx * ratio - view.x) / view.scale;
    const ly = (pendingClick.sy * ratio - view.y) / view.scale;
    pendingClick = null;
    return { x: lx + camX, y: ly + camY };
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    pendingClick = null;
    spaceSwing = false;
    pendingActs = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Gather wood and stone, build a campfire before night.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    const nights = world.state.nightsSurvived;
    if (nights > best) {
      best = nights;
      saveBest(best);
    }
    if (won) audio.win();
    else audio.lose();
    announce(won ? `You survived ${nights} nights. You win.` : `Game over on day ${world.state.day}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_CHOP) audio.chop();
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_CRAFT) audio.craft();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_HIT) {
      audio.hurt();
      announce(`A wolf bit you. Health ${Math.round(world.state.player.health)}.`);
    }
    if (events & EVENT_WOLF_DIE) audio.wolfDie();
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
      return;
    }
    if (screen === SCREEN_PLAY) {
      let acts = 0;
      if (actions & ACTION_CRAFT_FIRE) acts |= ACT_FIRE;
      if (actions & ACTION_CRAFT_SPIKES) acts |= ACT_SPIKES;
      if (actions & ACTION_COOK) acts |= ACT_COOK;
      if (actions & ACTION_BANDAGE) acts |= ACT_BANDAGE;
      if (actions & ACTION_EAT) acts |= ACT_EAT;
      pendingActs = acts;
    }
  }

  function step() {
    // The title screen shows the island at rest: the clock does not run there.
    if (screen === SCREEN_TITLE) return;
    const swing = swingWorld();
    const move = input.move();
    const acts = pendingActs;
    pendingActs = 0;
    const events = world.step(STEP, move, swing, acts);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const nearFire = world.state.fires.some((f) => f.fuel > 0 && Math.hypot(f.x - world.state.player.x, f.y - world.state.player.y) < 320);
    audio.crackle(1 / 60, nearFire && screen === SCREEN_PLAY);
    renderer.draw(world, screen, best, now / 1000);
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberfall. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
