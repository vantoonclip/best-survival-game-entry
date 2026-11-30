// Emberfall's rules and state, with no drawing and no browser in it: the island, the player,
// gathering, crafting, the day-night cycle, the wolves, and winning and losing. step() advances
// one fixed step and returns what happened as bit flags, so the caller can react (sound, text)
// without the world knowing about screens or speakers. Nothing here allocates after
// createWorld returns, except the small floater and particle lists, which are capped.
import {
  BUSH, COST, DAY, FIRE, FOOD, NIGHTS_TO_WIN, PLAYER, ROCK, SCATTER, SPIKES, TREE, WOLF, WORLD,
} from './config.js';

export const EVENT_HIT = 1;
export const EVENT_PICKUP = 2;
export const EVENT_CRAFT = 4;
export const EVENT_WOLF_DIE = 8;
export const EVENT_WIN = 16;
export const EVENT_OVER = 32;
export const EVENT_EAT = 64;
export const EVENT_CHOP = 128;

/** One-shot craft/eat requests the loop hands to step(). */
export const ACT_FIRE = 1;
export const ACT_SPIKES = 2;
export const ACT_COOK = 4;
export const ACT_BANDAGE = 8;
export const ACT_EAT = 16;

const CYCLE = DAY.day + DAY.dusk + DAY.night + DAY.dawn;
const ISLAND = { x: WORLD.width / 2, y: WORLD.height / 2, rx: 880, ry: 560 };
const SAND = { rx: 760, ry: 470 };

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** 0..1 inside the island ellipse; above 1 is water. */
function islandAt(x, y) {
  const dx = (x - ISLAND.x) / ISLAND.rx;
  const dy = (y - ISLAND.y) / ISLAND.ry;
  return dx * dx + dy * dy;
}

export function createWorld(random) {
  const player = {
    x: ISLAND.x, y: ISLAND.y + 40, faceX: 0, faceY: -1,
    health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
    swing: 0, swingAimX: 0, swingAimY: -1, invulnerable: 0,
  };
  const inv = { wood: 0, stone: 0, berries: 0, raw: 0, cooked: 0 };
  const trees = [];
  const rocks = [];
  const bushes = [];
  const flowers = [];
  const pebbles = [];
  const fires = [];
  const spikes = [];
  const wolves = [];
  const particles = [];
  const floaters = [];
  const state = {
    player, inv, trees, rocks, bushes, flowers, pebbles, fires, spikes, wolves,
    particles, floaters,
    clock: 0, day: 1, nightsSurvived: 0, won: false, over: false,
    stats: { wood: 0, stone: 0, berries: 0, wolves: 0, crafted: 0, eaten: 0 },
    hungryWarned: false,
  };

  /** Day phase at the clock: day, dusk, night or dawn, with 0..1 progress through it. */
  function phase() {
    const t = state.clock % CYCLE;
    if (t < DAY.day) return { name: 'day', progress: t / DAY.day };
    if (t < DAY.day + DAY.dusk) return { name: 'dusk', progress: (t - DAY.day) / DAY.dusk };
    if (t < DAY.day + DAY.dusk + DAY.night) return { name: 'night', progress: (t - DAY.day - DAY.dusk) / DAY.night };
    return { name: 'dawn', progress: (t - DAY.day - DAY.dusk - DAY.night) / DAY.dawn };
  }

  function scatter(count, minR, place) {
    let made = 0;
    for (let tries = 0; tries < count * 30 && made < count; tries += 1) {
      const angle = random() * Math.PI * 2;
      const r = Math.sqrt(random());
      const x = ISLAND.x + Math.cos(angle) * SAND.rx * r;
      const y = ISLAND.y + Math.sin(angle) * SAND.ry * r;
      if (dist(x, y, player.x, player.y) < minR) continue;
      place(x, y);
      made += 1;
    }
  }

  function reset() {
    trees.length = 0;
    rocks.length = 0;
    bushes.length = 0;
    flowers.length = 0;
    pebbles.length = 0;
    fires.length = 0;
    spikes.length = 0;
    wolves.length = 0;
    particles.length = 0;
    floaters.length = 0;
    player.x = ISLAND.x;
    player.y = ISLAND.y + 40;
    player.faceX = 0;
    player.faceY = -1;
    player.health = PLAYER.maxHealth;
    player.hunger = PLAYER.maxHunger;
    player.swing = 0;
    player.invulnerable = 0;
    inv.wood = 0;
    inv.stone = 0;
    inv.berries = 0;
    inv.raw = 0;
    inv.cooked = 0;
    state.clock = 0;
    state.day = 1;
    state.nightsSurvived = 0;
    state.won = false;
    state.over = false;
    state.stats.wood = 0;
    state.stats.stone = 0;
    state.stats.berries = 0;
    state.stats.wolves = 0;
    state.stats.crafted = 0;
    state.stats.eaten = 0;
    state.hungryWarned = false;
    scatter(SCATTER.trees, 120, (x, y) => trees.push({ x, y, hits: TREE.hits, shake: 0, sway: random() * Math.PI * 2 }));
    scatter(SCATTER.rocks, 120, (x, y) => rocks.push({ x, y, hits: ROCK.hits, shake: 0, rot: random() * Math.PI }));
    scatter(SCATTER.bushes, 140, (x, y) => bushes.push({ x, y, berries: BUSH.berries, regrow: 0, sway: random() * Math.PI * 2 }));
    scatter(SCATTER.flowers, 60, (x, y) => flowers.push({ x, y, kind: Math.floor(random() * 3) }));
    scatter(SCATTER.pebbles, 60, (x, y) => pebbles.push({ x, y, r: 3 + random() * 5 }));
  }

  function floater(x, y, text, color) {
    if (floaters.length > 24) floaters.shift();
    floaters.push({ x, y, text, color, life: 1.2 });
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      if (particles.length > 120) return;
      const a = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.8);
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + random() * 0.4, color, size: 2 + random() * 3 });
    }
  }

  function nearestFire(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const fire of fires) {
      if (fire.fuel <= 0) continue;
      const d = dist(x, y, fire.x, fire.y);
      if (d < bestD) {
        bestD = d;
        best = fire;
      }
    }
    return { fire: best, d: bestD };
  }

  function litFireNear(x, y, radius) {
    const { fire, d } = nearestFire(x, y);
    return fire !== null && d < radius;
  }

  function feedFire() {
    const { fire, d } = nearestFire(player.x, player.y);
    if (fire === null || d > 90 || inv.wood <= 0) return false;
    inv.wood -= 1;
    fire.fuel = Math.min(FIRE.fuelMax, fire.fuel + FIRE.fuelPerWood);
    floater(fire.x, fire.y - 30, '+30 fire', '#ffd23f');
    burst(fire.x, fire.y - 10, '#ff7a1a', 8, 60);
    return true;
  }

  function swingAt(tx, ty) {
    if (player.swing > 0) return 0;
    const dx = tx - player.x;
    const dy = ty - player.y;
    const len = Math.hypot(dx, dy) || 1;
    player.faceX = dx / len;
    player.faceY = dy / len;
    player.swingAimX = player.faceX;
    player.swingAimY = player.faceY;
    player.swing = PLAYER.swingCooldown;
    let events = 0;

    // Feeding a campfire with wood comes before the axe: click the fire to stoke it.
    const { fire, d } = nearestFire(tx, ty);
    if (fire !== null && d < 46 && dist(player.x, player.y, fire.x, fire.y) < 110) {
      if (feedFire()) return EVENT_PICKUP;
    }

    const aim = Math.atan2(dy, dx);
    let best = null;
    let bestD = Infinity;
    let bestKind = '';
    const consider = (x, y, radius, kind) => {
      const dd = dist(player.x, player.y, x, y) - radius;
      if (dd > PLAYER.reach) return;
      const ang = Math.atan2(y - player.y, x - player.x);
      let diff = Math.abs(ang - aim);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > 1.1) return;
      if (dd < bestD) {
        bestD = dd;
        best = { x, y };
        bestKind = kind;
      }
    };
    for (const wolf of wolves) consider(wolf.x, wolf.y, WOLF.radius, 'wolf');
    for (const tree of trees) consider(tree.x, tree.y, TREE.radius, 'tree');
    for (const rock of rocks) consider(rock.x, rock.y, ROCK.radius, 'rock');
    for (const bush of bushes) if (bush.berries > 0) consider(bush.x, bush.y, BUSH.radius, 'bush');
    if (best === null) return 0;

    if (bestKind === 'wolf') {
      const wolf = wolves.find((w) => w.x === best.x && w.y === best.y);
      wolf.health -= 1;
      wolf.flash = 0.18;
      wolf.x += player.faceX * 14;
      wolf.y += player.faceY * 14;
      burst(wolf.x, wolf.y, '#ff5a4d', 6, 90);
      floater(wolf.x, wolf.y - 22, '-1', '#ff8a80');
      if (wolf.health <= 0) {
        wolves.splice(wolves.indexOf(wolf), 1);
        inv.raw += 2;
        state.stats.wolves += 1;
        floater(wolf.x, wolf.y - 22, '+2 raw meat', '#f2a541');
        burst(wolf.x, wolf.y, '#8d97a3', 12, 110);
        events |= EVENT_WOLF_DIE;
      }
      return events | EVENT_CHOP;
    }
    if (bestKind === 'tree') {
      const tree = trees.find((t) => t.x === best.x && t.y === best.y);
      tree.hits -= 1;
      tree.shake = 0.25;
      burst(tree.x, tree.y - 20, '#4da34d', 8, 80);
      if (tree.hits <= 0) {
        trees.splice(trees.indexOf(tree), 1);
        inv.wood += TREE.wood;
        state.stats.wood += TREE.wood;
        floater(tree.x, tree.y - 40, `+${TREE.wood} wood`, '#e0c98f');
        burst(tree.x, tree.y - 10, '#6b4a2f', 12, 120);
        events |= EVENT_PICKUP;
      }
      return events | EVENT_CHOP;
    }
    if (bestKind === 'rock') {
      const rock = rocks.find((r) => r.x === best.x && r.y === best.y);
      rock.hits -= 1;
      rock.shake = 0.25;
      burst(rock.x, rock.y - 10, '#c8cfd6', 6, 70);
      if (rock.hits <= 0) {
        rocks.splice(rocks.indexOf(rock), 1);
        inv.stone += ROCK.stone;
        state.stats.stone += ROCK.stone;
        floater(rock.x, rock.y - 30, `+${ROCK.stone} stone`, '#c8cfd6');
        burst(rock.x, rock.y - 8, '#8d97a3', 12, 110);
        events |= EVENT_PICKUP;
      }
      return events | EVENT_CHOP;
    }
    const bush = bushes.find((b) => b.x === best.x && b.y === best.y);
    bush.berries = 0;
    bush.regrow = BUSH.regrow;
    inv.berries += BUSH.berries;
    state.stats.berries += BUSH.berries;
    floater(bush.x, bush.y - 26, `+${BUSH.berries} berries`, '#e5484d');
    burst(bush.x, bush.y - 8, '#e5484d', 8, 70);
    return EVENT_PICKUP;
  }

  function craft(kind) {
    if (kind === 'fire') {
      if (inv.wood < COST.campfire.wood || inv.stone < COST.campfire.stone) return 0;
      if (fires.length >= 4) return 0;
      inv.wood -= COST.campfire.wood;
      inv.stone -= COST.campfire.stone;
      fires.push({ x: player.x + player.faceX * 44, y: player.y + player.faceY * 44, fuel: FIRE.fuelStart, flicker: random() * 10 });
      state.stats.crafted += 1;
      return EVENT_CRAFT;
    }
    if (kind === 'spikes') {
      if (inv.wood < COST.spikes.wood) return 0;
      inv.wood -= COST.spikes.wood;
      spikes.push({ x: player.x + player.faceX * 40, y: player.y + player.faceY * 40, hits: SPIKES.hits });
      state.stats.crafted += 1;
      return EVENT_CRAFT;
    }
    if (kind === 'cook') {
      if (inv.raw <= 0 || !litFireNear(player.x, player.y, FIRE.lightRadius)) return 0;
      inv.raw -= 1;
      inv.cooked += 1;
      floater(player.x, player.y - 30, '+1 cooked meat', '#f2a541');
      return EVENT_CRAFT;
    }
    if (inv.berries < COST.bandage.berries) return 0;
    inv.berries -= COST.bandage.berries;
    player.health = Math.min(PLAYER.maxHealth, player.health + 25);
    floater(player.x, player.y - 30, '+25 health', '#7ee787');
    return EVENT_CRAFT;
  }

  function eat() {
    if (inv.berries > 0) {
      inv.berries -= 1;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + FOOD.berries.hunger);
    } else if (inv.cooked > 0) {
      inv.cooked -= 1;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + FOOD.cooked.hunger);
      player.health = Math.min(PLAYER.maxHealth, player.health + FOOD.cooked.health);
    } else if (inv.raw > 0) {
      inv.raw -= 1;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + FOOD.raw.hunger);
      player.health = Math.max(1, player.health + FOOD.raw.health);
    } else return 0;
    state.stats.eaten += 1;
    floater(player.x, player.y - 30, 'Yum', '#7ee787');
    return EVENT_EAT;
  }

  function spawnWolves(count) {
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const x = ISLAND.x + Math.cos(angle) * 700;
      const y = ISLAND.y + Math.sin(angle) * 430;
      if (dist(x, y, player.x, player.y) < 420) continue;
      wolves.push({ x, y, health: WOLF.health, biteAt: 0, flash: 0, circle: random() * Math.PI * 2, speed: WOLF.speed * (0.9 + random() * 0.2) });
    }
  }

  function clampToIsland(body, radius) {
    const at = islandAt(body.x, body.y);
    if (at > 0.94) {
      const k = Math.sqrt(0.94 / at);
      body.x = ISLAND.x + (body.x - ISLAND.x) * k;
      body.y = ISLAND.y + (body.y - ISLAND.y) * k;
    }
  }

  /**
   * One fixed step. `move` is the normalized move vector, `swing` a world point to swing at
   * (or null), `acts` a bitmask of one-shot ACT_* requests. Returns EVENT_* flags.
   */
  function step(dt, move, swing, acts) {
    let events = 0;
    if (state.won || state.over) return 0;
    const before = phase();
    state.clock += dt;
    const now = phase();
    state.day = Math.floor(state.clock / CYCLE) + 1;

    // Night falls: the pack arrives. Dawn breaks: a night survived.
    if (before.name !== 'night' && now.name === 'night') spawnWolves(1 + state.day);
    if (before.name === 'night' && now.name === 'dawn') {
      state.nightsSurvived += 1;
      for (const wolf of wolves) wolf.fleeing = true;
      if (state.nightsSurvived >= NIGHTS_TO_WIN) {
        state.won = true;
        return EVENT_WIN;
      }
    }

    // Hunger, then starvation.
    player.hunger = Math.max(0, player.hunger - PLAYER.hungerDrain * dt);
    if (player.hunger <= 0) player.health -= PLAYER.starveDrain * dt;
    if (player.hunger < 25 && !state.hungryWarned) {
      state.hungryWarned = true;
      floater(player.x, player.y - 34, 'Hungry! Press E to eat', '#f2a541');
    } else if (player.hunger > 40) state.hungryWarned = false;

    // Move.
    const len = Math.hypot(move.x, move.y);
    if (len > 0.01) {
      const nx = move.x / len;
      const ny = move.y / len;
      player.x += nx * PLAYER.speed * dt;
      player.y += ny * PLAYER.speed * dt;
      player.faceX = nx;
      player.faceY = ny;
      clampToIsland(player, PLAYER.radius);
    }
    if (player.swing > 0) player.swing = Math.max(0, player.swing - dt);
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);

    if (swing !== null) events |= swingAt(swing.x, swing.y);
    if (acts & ACT_FIRE) events |= craft('fire');
    if (acts & ACT_SPIKES) events |= craft('spikes');
    if (acts & ACT_COOK) events |= craft('cook');
    if (acts & ACT_BANDAGE) events |= craft('bandage');
    if (acts & ACT_EAT) events |= eat();

    // Fires burn down; embers drift up.
    for (let i = fires.length - 1; i >= 0; i -= 1) {
      const fire = fires[i];
      fire.flicker += dt;
      if (fire.fuel > 0) {
        fire.fuel = Math.max(0, fire.fuel - dt);
        if (random() < dt * 6 && particles.length < 120) {
          particles.push({ x: fire.x + (random() - 0.5) * 14, y: fire.y - 14, vx: (random() - 0.5) * 12, vy: -28 - random() * 22, life: 0.7, color: '#ffb347', size: 2 });
        }
      }
    }

    // Berry bushes regrow.
    for (const bush of bushes) {
      if (bush.berries === 0) {
        bush.regrow -= dt;
        if (bush.regrow <= 0) bush.berries = BUSH.berries;
      }
    }
    for (const tree of trees) if (tree.shake > 0) tree.shake = Math.max(0, tree.shake - dt);
    for (const rock of rocks) if (rock.shake > 0) rock.shake = Math.max(0, rock.shake - dt);

    // Wolves: chase, circle the firelight, bite, flee at dawn, bleed on spikes.
    const dark = now.name === 'night';
    for (let i = wolves.length - 1; i >= 0; i -= 1) {
      const wolf = wolves[i];
      if (wolf.flash > 0) wolf.flash = Math.max(0, wolf.flash - dt);
      const dPlayer = dist(wolf.x, wolf.y, player.x, player.y);
      let tx;
      let ty;
      let speed = wolf.speed;
      if (wolf.fleeing) {
        const away = Math.atan2(wolf.y - player.y, wolf.x - player.x);
        tx = wolf.x + Math.cos(away) * 100;
        ty = wolf.y + Math.sin(away) * 100;
        speed = wolf.speed * 1.25;
        if (islandAt(wolf.x, wolf.y) > 0.9) wolves.splice(i, 1);
      } else if (dark && litFireNear(player.x, player.y, FIRE.lightRadius) && dPlayer < FIRE.lightRadius + 60) {
        // The pack will not step into the firelight: it paces the edge, waiting.
        const { fire } = nearestFire(player.x, player.y);
        wolf.circle += dt * 0.5;
        const edge = FIRE.lightRadius + WOLF.fireKeepOut;
        tx = fire.x + Math.cos(wolf.circle) * edge;
        ty = fire.y + Math.sin(wolf.circle) * edge;
        speed = wolf.speed * 0.55;
      } else {
        tx = player.x;
        ty = player.y;
      }
      const dx = tx - wolf.x;
      const dy = ty - wolf.y;
      const dl = Math.hypot(dx, dy) || 1;
      wolf.x += (dx / dl) * speed * dt;
      wolf.y += (dy / dl) * speed * dt;
      clampToIsland(wolf, WOLF.radius);
      if (!wolf.fleeing && dPlayer < PLAYER.radius + WOLF.radius + 6 && player.invulnerable === 0) {
        if (state.clock - wolf.biteAt > WOLF.biteCooldown) {
          wolf.biteAt = state.clock;
          player.health -= WOLF.bite;
          player.invulnerable = PLAYER.invulnerable;
          player.x += ((player.x - wolf.x) / (dPlayer || 1)) * 18;
          player.y += ((player.y - wolf.y) / (dPlayer || 1)) * 18;
          burst(player.x, player.y, '#ff5a4d', 8, 100);
          floater(player.x, player.y - 28, `-${WOLF.bite}`, '#ff8a80');
          events |= EVENT_HIT;
        }
      }
      for (let s = spikes.length - 1; s >= 0; s -= 1) {
        const spike = spikes[s];
        if (dist(wolf.x, wolf.y, spike.x, spike.y) < WOLF.radius + SPIKES.radius) {
          wolf.health -= SPIKES.damage;
          spike.hits -= 1;
          wolf.x += ((wolf.x - spike.x) / (dist(wolf.x, wolf.y, spike.x, spike.y) || 1)) * 22;
          wolf.y += ((wolf.y - spike.y) / (dist(wolf.x, wolf.y, spike.x, spike.y) || 1)) * 22;
          burst(wolf.x, wolf.y, '#8a6a3f', 6, 90);
          if (spike.hits <= 0) spikes.splice(s, 1);
          if (wolf.health <= 0) {
            wolves.splice(i, 1);
            inv.raw += 2;
            state.stats.wolves += 1;
            floater(wolf.x, wolf.y - 22, '+2 raw meat', '#f2a541');
            events |= EVENT_WOLF_DIE;
          }
          break;
        }
      }
    }

    // Particles and floaters age.
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = floaters.length - 1; i >= 0; i -= 1) {
      const f = floaters[i];
      f.y -= 22 * dt;
      f.life -= dt;
      if (f.life <= 0) floaters.splice(i, 1);
    }

    if (player.health <= 0) {
      player.health = 0;
      state.over = true;
      return events | EVENT_OVER;
    }
    return events;
  }

  reset();
  return { state, reset, step, phase, islandAt };
}
