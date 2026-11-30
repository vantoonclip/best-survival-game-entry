'use strict';
/* Seeded randomness for EMBERFALL. The whole island — where every tree, rock
   and bush stands — comes from one seed, so the same seed always grows the
   same island and a play-test can be replayed exactly. */

// mulberry32: small, fast, and good enough for scattering a world.
function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A number in [min, max) from the given rng.
function rngRange(rng, min, max) {
  return min + rng() * (max - min);
}

// An integer in [min, max] from the given rng.
function rngInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

// One element of an array, picked by the rng.
function rngPick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

// A point inside the island ellipse, keeping a margin from its edge.
function rngIslandPoint(rng, margin) {
  const m = margin === undefined ? 46 : margin;
  for (let tries = 0; tries < 40; tries++) {
    const angle = rng() * Math.PI * 2;
    const reach = Math.sqrt(rng());
    const x = CFG.islandX + Math.cos(angle) * (CFG.islandRX - m) * reach;
    const y = CFG.islandY + Math.sin(angle) * (CFG.islandRY - m) * reach;
    if (Math.hypot(x - CFG.islandX, y - CFG.islandY) > 90) return { x, y };
  }
  return { x: CFG.islandX + 120, y: CFG.islandY - 60 };
}
