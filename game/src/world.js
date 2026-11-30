'use strict';
/* EMBERFALL world: the rules and the state. No DOM in here on purpose —
   the same file runs in the browser and in a headless Node rule test.
   A game is one plain object; tickGame advances it by dt seconds. */

// Which part of the cycle a clock time falls in.
function phaseAt(cycleT) {
  if (cycleT < CFG.dayLength) return 'day';
  if (cycleT < CFG.dayLength + CFG.duskLength) return 'dusk';
  if (cycleT < CFG.dayLength + CFG.duskLength + CFG.nightLength) return 'night';
  return 'dawn';
}

// The clock time when a phase starts, inside one cycle.
function phaseStart(phase) {
  if (phase === 'day') return 0;
  if (phase === 'dusk') return CFG.dayLength;
  if (phase === 'night') return CFG.dayLength + CFG.duskLength;
  return CFG.dayLength + CFG.duskLength + CFG.nightLength;
}

// A fresh game. The seed decides the island; everything else starts the same.
function newGame(seed) {
  const rng = makeRng(seed);
  const g = {
    seed,
    screen: 'title', // title | play | pause | win | lose
    cycleT: 0,
    day: 1,
    nightsSurvived: 0,
    phase: 'day',
    elapsed: 0,
    muted: false,
    player: {
      x: CFG.islandX,
      y: CFG.islandY,
      hp: CFG.hpMax,
      hunger: CFG.hungerMax,
      facing: 1,
      walkPhase: 0,
      moving: false,
      swingT: 0,
      swingAngle: 0,
      hurtT: 0,
    },
    inv: { wood: 0, stone: 0, berry: 0, rawMeat: 0, cookedMeat: 0, bandage: 0 },
    resources: [],
    fires: [],
    traps: [],
    wolves: [],
    particles: [],
    floats: [],
    message: '',
    messageT: 0,
    stats: { gathered: 0, built: 0, wolvesKilled: 0, eaten: 0, nightsFaced: 0 },
    nightSpawned: false,
    dawnCounted: false,
    over: false,
  };
  scatterResources(g, rng);
  return g;
}

// Fill the island with trees, rocks and berry bushes from the seed.
function scatterResources(g, rng) {
  const taken = [];
  function farEnough(x, y) {
    for (const p of taken) {
      if (Math.hypot(p.x - x, p.y - y) < 52) return false;
    }
    return true;
  }
  function place(kind, count, make) {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < 300) {
      guard++;
      const p = rngIslandPoint(rng, 40);
      if (!farEnough(p.x, p.y)) continue;
      taken.push(p);
      g.resources.push(make(p, rng));
      placed++;
    }
  }
  place('tree', CFG.treeCount, (p, r) => ({
    kind: 'tree', x: p.x, y: p.y, hitsLeft: CFG.treeHits,
    size: rngRange(r, 0.85, 1.25), sway: rngRange(r, 0, Math.PI * 2),
  }));
  place('rock', CFG.rockCount, (p, r) => ({
    kind: 'rock', x: p.x, y: p.y, hitsLeft: CFG.rockHits,
    size: rngRange(r, 0.8, 1.2), rot: rngRange(r, 0, Math.PI),
  }));
  place('bush', CFG.bushCount, (p, r) => ({
    kind: 'bush', x: p.x, y: p.y, berries: CFG.berryPerBush,
    regrowT: 0, size: rngRange(r, 0.85, 1.2),
  }));
}

// Keep a point on the island: clamp it back inside the ellipse.
function clampToIsland(x, y) {
  const dx = (x - CFG.islandX) / CFG.islandRX;
  const dy = (y - CFG.islandY) / CFG.islandRY;
  const d = Math.hypot(dx, dy);
  if (d <= 0.92) return { x, y };
  const s = 0.92 / d;
  return { x: CFG.islandX + dx * s * CFG.islandRX, y: CFG.islandY + dy * s * CFG.islandRY };
}

// Small helpers the renderer and the autopilot share.
function addFloat(g, x, y, text, color) {
  g.floats.push({ x, y, text, color: color || '#ffffff', ttl: 1.4 });
}

function burst(g, x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (speed || 90) * (0.4 + Math.random() * 0.8);
    g.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
      ttl: 0.5 + Math.random() * 0.4, color, size: 2 + Math.random() * 3,
    });
  }
}

function say(g, text, seconds) {
  g.message = text;
  g.messageT = seconds || 2.6;
}

// The nearest lit campfire to a point, or null.
function nearestLitFire(g, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const f of g.fires) {
    if (f.fuel <= 0) continue;
    const d = Math.hypot(f.x - x, f.y - y);
    if (d < bestD) { bestD = d; best = f; }
  }
  return best ? { fire: best, dist: bestD } : null;
}

// Is this point inside any campfire's light?
function inFirelight(g, x, y) {
  for (const f of g.fires) {
    if (f.fuel > 0 && Math.hypot(f.x - x, f.y - y) < CFG.fireLightRadius) return true;
  }
  return false;
}

// ---- building ---------------------------------------------------------------

function canAfford(inv, cost) {
  for (const k of Object.keys(cost)) {
    if ((inv[k] || 0) < cost[k]) return false;
  }
  return true;
}

function payCost(inv, cost) {
  for (const k of Object.keys(cost)) inv[k] -= cost[k];
}

// Build a campfire next to the player.
function buildFire(g) {
  if (!canAfford(g.inv, CFG.fireCost)) {
    say(g, 'Butuh 5 kayu + 3 batu untuk api unggun!');
    return false;
  }
  payCost(g.inv, CFG.fireCost);
  const spot = clampToIsland(g.player.x + 44 * g.player.facing, g.player.y + 26);
  g.fires.push({ x: spot.x, y: spot.y, fuel: CFG.fireFuelSeconds });
  g.stats.built++;
  burst(g, spot.x, spot.y, '#ffb13e', 16, 120);
  say(g, 'Api unggun menyala! Tetap di dalam cahayanya saat malam.');
  return true;
}

// Build a thorn trap at the player's feet.
function buildTrap(g) {
  if (!canAfford(g.inv, CFG.trapCost)) {
    say(g, 'Butuh 4 kayu untuk perangkap duri!');
    return false;
  }
  payCost(g.inv, CFG.trapCost);
  g.traps.push({ x: g.player.x, y: g.player.y + 14, uses: CFG.trapUses });
  g.stats.built++;
  say(g, 'Perangkap duri terpasang. Serigala yang menginjaknya terluka.');
  return true;
}

// Cook one raw meat at the nearest lit fire.
function cookMeat(g) {
  if (g.inv.rawMeat < 1) {
    say(g, 'Tidak ada daging mentah. Bunuh serigala dulu!');
    return false;
  }
  const near = nearestLitFire(g, g.player.x, g.player.y);
  if (!near || near.dist > 150) {
    say(g, 'Masak hanya bisa di dekat api yang menyala!');
    return false;
  }
  g.inv.rawMeat--;
  g.inv.cookedMeat++;
  burst(g, near.fire.x, near.fire.y - 10, '#ff8a2a', 10, 70);
  say(g, 'Daging matang! (+42 lapar saat dimakan)');
  return true;
}

// Weave a bandage from two berries.
function craftBandage(g) {
  if (!canAfford(g.inv, CFG.bandageCost)) {
    say(g, 'Butuh 2 berry untuk satu perban!');
    return false;
  }
  payCost(g.inv, CFG.bandageCost);
  g.inv.bandage++;
  say(g, 'Perban siap. Tekan Q untuk memakai (+35 nyawa).');
  return true;
}

function useBandage(g) {
  if (g.inv.bandage < 1) {
    say(g, 'Tidak ada perban. Buat dengan tombol 4 (2 berry).');
    return false;
  }
  if (g.player.hp >= CFG.hpMax) {
    say(g, 'Nyawamu sudah penuh.');
    return false;
  }
  g.inv.bandage--;
  g.player.hp = Math.min(CFG.hpMax, g.player.hp + CFG.bandageHeal);
  addFloat(g, g.player.x, g.player.y - 44, '+35', '#58d654');
  return true;
}

// Eat the best food on hand: berry first, then cooked meat, then raw meat.
function eatFood(g) {
  const p = g.player;
  if (g.inv.berry > 0) {
    g.inv.berry--;
    p.hunger = Math.min(CFG.hungerMax, p.hunger + CFG.berryHunger);
    addFloat(g, p.x, p.y - 44, '+16 lapar', '#ffb13e');
  } else if (g.inv.cookedMeat > 0) {
    g.inv.cookedMeat--;
    p.hunger = Math.min(CFG.hungerMax, p.hunger + CFG.cookedHunger);
    addFloat(g, p.x, p.y - 44, '+42 lapar', '#ffb13e');
  } else if (g.inv.rawMeat > 0) {
    g.inv.rawMeat--;
    p.hunger = Math.min(CFG.hungerMax, p.hunger + CFG.rawHunger);
    p.hp = Math.max(1, p.hp - CFG.rawHpCost);
    addFloat(g, p.x, p.y - 44, '+10 lapar, -3 nyawa', '#ff9d5c');
  } else {
    say(g, 'Tidak ada makanan! Kumpulkan berry dari semak.');
    return false;
  }
  g.stats.eaten++;
  return true;
}

// ---- wolves -----------------------------------------------------------------

function spawnWolfAt(g, x, y) {
  g.wolves.push({
    x, y, hp: CFG.wolfHp, angle: Math.random() * Math.PI * 2,
    mode: 'circle', biteT: 0, growlT: 2 + Math.random() * 3, flashT: 0,
    probeT: 5 + Math.random() * 6, probeX: 0, probeY: 0,
  });
}

// Night falls: wolves step out of the dark at the island's edge.
function summonNightWolves(g) {
  const count = 2 + g.nightsSurvived;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.8;
    const x = CFG.islandX + Math.cos(a) * (CFG.islandRX - 30);
    const y = CFG.islandY + Math.sin(a) * (CFG.islandRY - 30);
    spawnWolfAt(g, x, y);
  }
  g.stats.nightsFaced++;
  say(g, 'Malam tiba... serigala datang! Tetap di cahaya api!', 4);
}

function killWolf(g, w) {
  w.hp = 0;
  g.inv.rawMeat += CFG.wolfMeatDrop;
  g.stats.wolvesKilled++;
  burst(g, w.x, w.y, '#8a8f99', 18, 130);
  addFloat(g, w.x, w.y - 30, '+2 daging mentah', '#ff9d5c');
}

// ---- the axe ----------------------------------------------------------------

// One axe swing: harvest a resource, refuel a fire, or hit a wolf.
function swingAxe(g, tx, ty, fx) {
  const p = g.player;
  if (p.swingT > 0) return;
  p.swingT = CFG.swingCooldown;
  p.swingAngle = Math.atan2(ty - p.y, tx - p.x);
  if (Math.abs(Math.cos(p.swingAngle)) > 0.25) p.facing = Math.cos(p.swingAngle) > 0 ? 1 : -1;

  // A lit fire in reach with wood on hand gets refuelled instead of chopped.
  const fire = nearestLitFire(g, p.x, p.y);
  if (fire && fire.dist < CFG.swingRange + 14 && g.inv.wood > 0) {
    g.inv.wood--;
    fire.fire.fuel += CFG.refuelSeconds;
    addFloat(g, fire.fire.x, fire.fire.y - 34, '+30 dtk api', '#ffd23e');
    if (fx) fx.refuel();
    return;
  }

  // Nearest wolf inside the swing arc takes the hit — nearest to where the
  // player clicked, so aiming at one wolf never hits the one beside it.
  let wolf = null;
  let wolfD = Infinity;
  for (const w of g.wolves) {
    if (w.hp <= 0) continue;
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    const dClick = Math.hypot(w.x - tx, w.y - ty);
    if (d < CFG.swingRange + 18 && dClick < wolfD) { wolfD = dClick; wolf = w; }
  }
  if (wolf) {
    wolf.hp -= CFG.wolfAxeDamage;
    wolf.flashT = 0.18;
    const ka = Math.atan2(wolf.y - p.y, wolf.x - p.x);
    wolf.x += Math.cos(ka) * 26;
    wolf.y += Math.sin(ka) * 26;
    burst(g, wolf.x, wolf.y, '#ff5340', 8, 100);
    if (wolf.hp <= 0) {
      killWolf(g, wolf);
      if (fx) fx.wolfDie();
    } else if (fx) fx.chop();
    return;
  }

  // Otherwise the swing lands on the resource nearest the click point.
  let target = null;
  let targetD = Infinity;
  for (const r of g.resources) {
    if (r.kind === 'bush' && r.berries <= 0) continue;
    if (r.kind !== 'bush' && r.hitsLeft <= 0) continue;
    const d = Math.hypot(r.x - p.x, r.y - p.y);
    const dClick = Math.hypot(r.x - tx, r.y - ty);
    if (d < CFG.swingRange + 22 && dClick < targetD) { targetD = dClick; target = r; }
  }
  if (!target) {
    if (fx) fx.swing();
    return;
  }
  harvest(g, target, fx);
}

function harvest(g, r, fx) {
  if (r.kind === 'tree') {
    r.hitsLeft--;
    g.inv.wood += CFG.woodPerHit;
    g.stats.gathered += CFG.woodPerHit;
    burst(g, r.x, r.y - 20, '#a9804e', 8, 80);
    addFloat(g, r.x, r.y - 52, '+2 kayu', '#ffd23e');
    if (fx) fx.chop();
    if (r.hitsLeft <= 0) burst(g, r.x, r.y - 30, '#3f8f3a', 20, 120);
  } else if (r.kind === 'rock') {
    r.hitsLeft--;
    g.inv.stone += CFG.stonePerHit;
    g.stats.gathered += CFG.stonePerHit;
    burst(g, r.x, r.y - 12, '#9aa0a8', 8, 80);
    addFloat(g, r.x, r.y - 40, '+2 batu', '#cfd6de');
    if (fx) fx.stone();
  } else {
    r.berries = 0;
    r.regrowT = CFG.bushRegrowSeconds;
    g.inv.berry += CFG.berryPerBush;
    g.stats.gathered += CFG.berryPerBush;
    burst(g, r.x, r.y - 12, '#e23b3b', 8, 70);
    addFloat(g, r.x, r.y - 36, '+2 berry', '#ff7b7b');
    if (fx) fx.pickup();
  }
}

// ---- main tick ---------------------------------------------------------------

// acts: { mx, my, swing: {x,y}|null, craft: 1|2|3|4|null, eat, bandage }
// fx: sound hooks { chop, stone, pickup, swing, craft, eat, hurt, growl,
//       wolfDie, refuel, win, lose } — all optional, ignored when missing.
function tickGame(g, dt, acts, fx) {
  if (g.screen !== 'play') return;
  const p = g.player;
  g.elapsed += dt;

  // Clock and phase changes.
  const prevPhase = g.phase;
  g.cycleT += dt;
  if (g.cycleT >= CFG.cycleLength) {
    g.cycleT -= CFG.cycleLength;
    g.day++;
    g.nightSpawned = false;
    g.dawnCounted = false;
  }
  g.phase = phaseAt(g.cycleT);
  if (g.phase !== prevPhase) {
    if (g.phase === 'night' && !g.nightSpawned) {
      g.nightSpawned = true;
      summonNightWolves(g);
      if (fx) fx.growl();
    }
    if (g.phase === 'dawn' && !g.dawnCounted) {
      g.dawnCounted = true;
      g.nightsSurvived++;
      for (const w of g.wolves) w.mode = 'flee';
      say(g, 'Fajar! Serigala kabur. Kamu bertahan satu malam lagi.', 4);
      if (g.nightsSurvived >= CFG.nightsToWin) {
        endGame(g, true, fx);
        return;
      }
    }
    if (g.phase === 'dusk') say(g, 'Senja — malam segera tiba. Nyalakan apimu!', 3);
  }

  // Hunger drains faster at night; starving eats health.
  const drain = g.phase === 'day' ? CFG.hungerDrainDay
    : g.phase === 'night' ? CFG.hungerDrainNight
    : g.phase === 'dusk' ? CFG.hungerDrainDusk : CFG.hungerDrainDawn;
  p.hunger = Math.max(0, p.hunger - drain * dt);
  if (p.hunger <= 0) {
    p.hp -= CFG.starveHpPerSecond * dt;
    if (Math.random() < dt * 0.5) addFloat(g, p.x, p.y - 44, 'Lapar...', '#ff9d5c');
  }

  // Movement.
  const mx = acts.mx || 0;
  const my = acts.my || 0;
  const len = Math.hypot(mx, my);
  p.moving = len > 0.1;
  if (p.moving) {
    const nx = p.x + (mx / len) * CFG.playerSpeed * dt;
    const ny = p.y + (my / len) * CFG.playerSpeed * dt;
    const clamped = clampToIsland(nx, ny);
    p.x = clamped.x;
    p.y = clamped.y;
    p.walkPhase += dt * 10;
    if (mx !== 0) p.facing = mx > 0 ? 1 : -1;
  }
  if (p.swingT > 0) p.swingT -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;

  // Actions.
  if (acts.swing) swingAxe(g, acts.swing.x, acts.swing.y, fx);
  if (acts.craft === 1 && buildFire(g) && fx) fx.craft();
  if (acts.craft === 2 && buildTrap(g) && fx) fx.craft();
  if (acts.craft === 3 && cookMeat(g) && fx) fx.craft();
  if (acts.craft === 4 && craftBandage(g) && fx) fx.craft();
  if (acts.eat && eatFood(g) && fx) fx.eat();
  if (acts.bandage && useBandage(g) && fx) fx.eat();

  // Fires burn down; a dead fire leaves a cold stone ring behind.
  for (const f of g.fires) {
    if (f.fuel > 0) {
      f.fuel = Math.max(0, f.fuel - dt);
      if (Math.random() < dt * 6) {
        g.particles.push({
          x: f.x + (Math.random() - 0.5) * 16, y: f.y - 8,
          vx: (Math.random() - 0.5) * 12, vy: -34 - Math.random() * 26,
          ttl: 0.5 + Math.random() * 0.4,
          color: Math.random() < 0.5 ? '#ff8a2a' : '#ffd23e', size: 2 + Math.random() * 3,
        });
      }
    }
  }

  // Berry bushes grow back.
  for (const r of g.resources) {
    if (r.kind === 'bush' && r.berries <= 0 && r.regrowT > 0) {
      r.regrowT -= dt;
      if (r.regrowT <= 0) r.berries = CFG.berryPerBush;
    }
  }

  // Wolves: circle the firelight, close in when there is none, bite, flee at dawn.
  for (const w of g.wolves) {
    if (w.hp <= 0) continue;
    if (w.flashT > 0) w.flashT -= dt;
    if (w.biteT > 0) w.biteT -= dt;
    if (w.growlT > 0) {
      w.growlT -= dt;
      if (w.growlT <= 0) {
        w.growlT = 4 + Math.random() * 5;
        if (fx && g.phase === 'night') fx.growl();
      }
    }
    if (w.mode === 'flee') {
      const a = Math.atan2(w.y - CFG.islandY, w.x - CFG.islandX);
      w.x += Math.cos(a) * CFG.wolfSpeedChase * dt;
      w.y += Math.sin(a) * CFG.wolfSpeedChase * dt;
      if (Math.hypot(w.x - CFG.islandX, w.y - CFG.islandY) > 640) w.hp = 0;
      continue;
    }
    const fire = nearestLitFire(g, w.x, w.y);
    const anchor = fire ? { x: fire.fire.x, y: fire.fire.y } : { x: p.x, y: p.y };
    // A bold wolf sometimes darts in toward the fire's edge, close enough
    // for the player's axe to reach — that is how raw meat gets on the menu.
    if (fire && w.mode === 'circle') {
      w.probeT -= dt;
      if (w.probeT <= 0) {
        w.mode = 'probe';
        const a = Math.atan2(w.y - anchor.y, w.x - anchor.x);
        w.probeX = anchor.x + Math.cos(a) * 95;
        w.probeY = anchor.y + Math.sin(a) * 95;
      }
    }
    if (w.mode === 'probe') {
      const dx = w.probeX - w.x;
      const dy = w.probeY - w.y;
      const d = Math.hypot(dx, dy);
      if (d < 14) {
        w.mode = 'circle';
        w.probeT = 7 + Math.random() * 6;
      } else {
        w.x += (dx / d) * CFG.wolfSpeedChase * dt;
        w.y += (dy / d) * CFG.wolfSpeedChase * dt;
      }
    } else {
      const distToAnchor = Math.hypot(w.x - anchor.x, w.y - anchor.y);
      if (fire && distToAnchor < CFG.fireLightRadius) {
        // Wolves never step into the light: back out to the edge.
        const a = Math.atan2(w.y - anchor.y, w.x - anchor.x);
        w.x = anchor.x + Math.cos(a) * CFG.fireLightRadius;
        w.y = anchor.y + Math.sin(a) * CFG.fireLightRadius;
      }
      // Steer onto a circling path: radially toward the orbit, tangentially
      // around it. With a fire the orbit stays outside the light; without one
      // the wolves close right in to bite.
      const orbit = fire ? CFG.wolfCircleRadius : 30;
      const ax = w.x - anchor.x;
      const ay = w.y - anchor.y;
      const ad = Math.hypot(ax, ay) || 1;
      const ux = ax / ad;
      const uy = ay / ad;
      const radial = Math.max(-1, Math.min(1, (orbit - ad) / 40));
      const dirX = ux * radial - uy * 0.6;
      const dirY = uy * radial + ux * 0.6;
      const dirLen = Math.hypot(dirX, dirY) || 1;
      const speed = fire ? CFG.wolfSpeedCircle : CFG.wolfSpeedChase;
      w.x += (dirX / dirLen) * speed * dt;
      w.y += (dirY / dirLen) * speed * dt;
    }
    // A wolf with no fire to hide from closes in and bites.
    const distToPlayer = Math.hypot(w.x - p.x, w.y - p.y);
    if (!fire && distToPlayer < 46 && w.biteT <= 0) {
      w.biteT = CFG.wolfBiteCooldown;
      p.hp -= CFG.wolfBiteDamage;
      p.hurtT = 0.4;
      addFloat(g, p.x, p.y - 44, '-12', '#ff5340');
      burst(g, p.x, p.y - 10, '#ff5340', 8, 90);
      if (fx) fx.hurt();
    }
  }
  g.wolves = g.wolves.filter((w) => w.hp > 0);

  // Thorns wound wolves that step on them.
  for (const t of g.traps) {
    if (t.uses <= 0) continue;
    for (const w of g.wolves) {
      if (w.hp <= 0) continue;
      if (Math.hypot(w.x - t.x, w.y - t.y) < CFG.trapRadius) {
        w.hp -= CFG.trapDamage;
        w.flashT = 0.2;
        t.uses--;
        burst(g, w.x, w.y, '#7ed957', 10, 100);
        addFloat(g, w.x, w.y - 28, '-30 duri', '#7ed957');
        if (w.hp <= 0) {
          killWolf(g, w);
          if (fx) fx.wolfDie();
        }
        break;
      }
    }
  }
  g.traps = g.traps.filter((t) => t.uses > 0);

  // Particles and floating text age out.
  for (const pt of g.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 40 * dt;
    pt.ttl -= dt;
  }
  g.particles = g.particles.filter((pt) => pt.ttl > 0);
  for (const f of g.floats) {
    f.y -= 26 * dt;
    f.ttl -= dt;
  }
  g.floats = g.floats.filter((f) => f.ttl > 0);
  if (g.messageT > 0) g.messageT -= dt;

  // Death by wounds or by hunger.
  if (p.hp <= 0) {
    p.hp = 0;
    endGame(g, false, fx);
  }
}

function endGame(g, won, fx) {
  g.over = true;
  g.screen = won ? 'win' : 'lose';
  if (fx) {
    if (won) fx.win();
    else fx.lose();
  }
}

// Start (or restart) a run from the title or end screens.
function startRun(g) {
  const fresh = newGame(g.seed);
  fresh.screen = 'play';
  return fresh;
}
