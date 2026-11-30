// The screenshot scenes behind ?shot=day|night|build|win. Each one plays the real rules
// forward from a fresh world, steered by a simple autopilot (gather by day, build a campfire
// before dark, stand in its light at night and swing at anything that comes close), so the
// frame is what a real game looks like and the same seed always gives the same frame.
import { ACT_BANDAGE, ACT_COOK, ACT_EAT, ACT_FIRE, ACT_SPIKES } from './world.js';
import { DAY, FIRE, PLAYER } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const STEP = 1 / 60;
const CYCLE = DAY.day + DAY.dusk + DAY.night + DAY.dawn;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function toward(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

function nearestLitFire(state) {
  let best = null;
  let bestD = Infinity;
  for (const fire of state.fires) {
    if (fire.fuel <= 0) continue;
    const d = dist(state.player.x, state.player.y, fire.x, fire.y);
    if (d < bestD) {
      bestD = d;
      best = fire;
    }
  }
  return best;
}

function nearestWolfInReach(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const wolf of state.wolves) {
    const d = dist(p.x, p.y, wolf.x, wolf.y);
    if (d < PLAYER.reach + 20 && d < bestD) {
      bestD = d;
      best = wolf;
    }
  }
  return best;
}

function nearestGatherable(state) {
  const p = state.player;
  const needWood = state.inv.wood < 8;
  const needStone = state.inv.stone < 6;
  let best = null;
  let bestD = Infinity;
  const consider = (x, y, ok) => {
    if (!ok) return;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = { x, y };
    }
  };
  for (const tree of state.trees) consider(tree.x, tree.y, needWood);
  for (const rock of state.rocks) consider(rock.x, rock.y, needStone);
  for (const bush of state.bushes) consider(bush.x, bush.y, bush.berries > 0 && state.inv.berries < 6);
  return best;
}

/** One autopilot decision: where to move, where to swing, what to craft or eat. */
function pilot(world) {
  const s = world.state;
  const p = s.player;
  const phase = world.phase().name;
  let acts = 0;
  if (p.hunger < 45 && (s.inv.berries > 0 || s.inv.cooked > 0 || s.inv.raw > 0)) acts |= ACT_EAT;

  const wolf = nearestWolfInReach(s);
  if (wolf !== null) return { move: { x: 0, y: 0 }, swing: { x: wolf.x, y: wolf.y }, acts };

  const fire = nearestLitFire(s);
  if ((phase === 'night' || phase === 'dusk') && fire !== null) {
    const d = dist(p.x, p.y, fire.x, fire.y);
    if (d > 70) return { move: toward(p, fire), swing: null, acts };
    if (phase === 'dusk' && s.inv.wood >= 4 && s.spikes.length < 3) acts |= ACT_SPIKES;
    if (s.inv.raw > 0) acts |= ACT_COOK;
    return { move: { x: 0, y: 0 }, swing: null, acts };
  }

  if (fire === null) {
    if (s.inv.wood >= 5 && s.inv.stone >= 3) return { move: { x: 0, y: 0 }, swing: null, acts: acts | ACT_FIRE };
    const target = nearestGatherable(s);
    if (target === null) return { move: { x: 0, y: 0 }, swing: null, acts };
    if (dist(p.x, p.y, target.x, target.y) < 70) return { move: { x: 0, y: 0 }, swing: target, acts };
    return { move: toward(p, target), swing: null, acts };
  }

  // Fire lit, daylight: stock up, then fortify and cook by the fire.
  const dFire = dist(p.x, p.y, fire.x, fire.y);
  if (phase === 'day' || phase === 'dawn') {
    if (s.inv.wood >= 8 && s.inv.stone >= 6 && s.spikes.length < 3) {
      if (dFire > 70) return { move: toward(p, fire), swing: null, acts };
      return { move: { x: 0, y: 0 }, swing: null, acts: acts | ACT_SPIKES };
    }
    if (s.inv.raw > 0 && dFire < FIRE.lightRadius) return { move: { x: 0, y: 0 }, swing: null, acts: acts | ACT_COOK };
    const target = nearestGatherable(s);
    if (target === null) return { move: { x: 0, y: 0 }, swing: null, acts };
    if (dist(p.x, p.y, target.x, target.y) < 70) return { move: { x: 0, y: 0 }, swing: target, acts };
    return { move: toward(p, target), swing: null, acts };
  }
  return { move: { x: 0, y: 0 }, swing: null, acts };
}

function runPilot(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.state.won || world.state.over) break;
    const decision = pilot(world);
    world.step(STEP, decision.move, decision.swing, decision.acts);
  }
}

/**
 * Set `world` to the named scene (day, night, build or win; any other name is day) and return
 * the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'win') {
    runPilot(world, CYCLE * 3 + 30);
    if (world.state.won) return { screen: SCREEN_WIN };
    if (world.state.over) return { screen: SCREEN_OVER };
    return { screen: SCREEN_PLAY };
  }
  if (name === 'night') {
    // Gather, build, then stand in the firelight early in the first night, while the pack
    // is still circling the light.
    runPilot(world, DAY.day + DAY.dusk + DAY.night * 0.2);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'build') {
    // Gather and fortify until dusk: fire, spikes, a stocked pack.
    runPilot(world, DAY.day + DAY.dusk * 0.5);
    return { screen: SCREEN_PLAY };
  }
  runPilot(world, 14);
  return { screen: SCREEN_PLAY };
}

export const SHOT_NAMES = ['day', 'night', 'build', 'win'];
export { SCREEN_TITLE };
