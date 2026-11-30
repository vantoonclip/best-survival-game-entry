'use strict';
/* EMBERFALL autopilot: stage one fixed scene per screenshot, from a fresh
   seeded game, so every render shows the real game in a real state.
   ?shot=day   — midday, gathering in full swing
   ?shot=night — midnight, wolves circling a lit campfire
   ?shot=build — dusk, fire and thorn traps built, crafting underway
   ?shot=win   — the win screen after three survived nights */

// Put the player somewhere useful and hand them a lived-in inventory.
function stageCommon(g, inv) {
  g.screen = 'play';
  Object.assign(g.inv, inv);
  return g;
}

// A lit fire with fresh fuel, placed near the island's centre.
function stageFire(g, x, y, fuel) {
  g.fires.push({ x, y, fuel: fuel === undefined ? 72 : fuel });
  return g.fires[g.fires.length - 1];
}

function stageShot(g, shot) {
  const p = g.player;
  if (shot === 'day') {
    stageCommon(g, { wood: 6, stone: 4, berry: 4, rawMeat: 0, cookedMeat: 0, bandage: 0 });
    g.cycleT = 34;
    g.phase = 'day';
    // The player has been working: two trees felled, one rock cracked.
    const trees = g.resources.filter((r) => r.kind === 'tree');
    if (trees[0]) trees[0].hitsLeft = 0;
    if (trees[1]) trees[1].hitsLeft = 1;
    const rocks = g.resources.filter((r) => r.kind === 'rock');
    if (rocks[0]) rocks[0].hitsLeft = 1;
    const near = trees[2] || trees[0];
    if (near) {
      p.x = near.x - 52;
      p.y = near.y + 18;
      p.facing = 1;
      p.swingT = 0.2;
      p.swingAngle = 0;
    }
    p.hunger = 88;
    say(g, 'Kayu terkumpul! Bangun api sebelum senja.', 5);
    return g;
  }

  if (shot === 'night') {
    stageCommon(g, { wood: 3, stone: 1, berry: 2, rawMeat: 2, cookedMeat: 1, bandage: 1 });
    g.cycleT = CFG.dayLength + CFG.duskLength + 22;
    g.phase = 'night';
    g.day = 1;
    const fire = stageFire(g, CFG.islandX, CFG.islandY + 10, 68);
    p.x = fire.x - 58;
    p.y = fire.y + 42;
    p.facing = 1;
    p.hp = 82;
    p.hunger = 61;
    g.stats.nightsFaced = 1;
    // Three wolves hold the edge of the firelight, growling.
    for (let i = 0; i < 3; i++) {
      const a = -0.6 + i * 0.9;
      spawnWolfAt(g, fire.x + Math.cos(a) * 232, fire.y + Math.sin(a) * 150);
      const w = g.wolves[g.wolves.length - 1];
      w.mode = 'circle';
    }
    say(g, 'Malam tiba... serigala datang! Tetap di cahaya api!', 5);
    return g;
  }

  if (shot === 'build') {
    stageCommon(g, { wood: 5, stone: 2, berry: 6, rawMeat: 1, cookedMeat: 0, bandage: 0 });
    g.cycleT = CFG.dayLength + 4;
    g.phase = 'dusk';
    const fire = stageFire(g, CFG.islandX - 40, CFG.islandY + 30, 90);
    g.traps.push({ x: fire.x - 90, y: fire.y + 60, uses: 2 });
    g.traps.push({ x: fire.x + 95, y: fire.y + 55, uses: 2 });
    p.x = fire.x - 50;
    p.y = fire.y + 58;
    p.facing = 1;
    p.hunger = 74;
    g.stats.built = 3;
    say(g, 'Api menyala, duri terpasang. Masak daging dengan tombol 3.', 5);
    return g;
  }

  if (shot === 'win') {
    g.screen = 'win';
    g.over = true;
    g.day = 4;
    g.nightsSurvived = 3;
    g.cycleT = CFG.dayLength + CFG.duskLength + CFG.nightLength + 4;
    g.phase = 'dawn';
    g.inv.wood = 4;
    g.inv.stone = 2;
    g.inv.berry = 3;
    g.inv.cookedMeat = 1;
    g.stats.gathered = 64;
    g.stats.built = 7;
    g.stats.wolvesKilled = 5;
    g.stats.eaten = 11;
    g.stats.nightsFaced = 3;
    p.hp = 68;
    p.hunger = 52;
    return g;
  }

  return g;
}
