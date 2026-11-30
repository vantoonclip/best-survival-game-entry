'use strict';
/* EMBERFALL renderer: everything the player sees, drawn on one canvas.
   The world is drawn first, then night darkness with holes of firelight,
   then the HUD and the screens, so the interface always stays readable. */

// Fixed star field for the night sky (positions from a hash, never random).
const STARS = [];
for (let i = 0; i < 90; i++) {
  const h = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  const x = (h - Math.floor(h)) * CFG.canvasW;
  const h2 = Math.sin(i * 269.5 + 183.3) * 28001.8384;
  const y = (h2 - Math.floor(h2)) * 300;
  STARS.push({ x, y, r: 0.6 + ((i * 37) % 10) / 10 });
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a, b, t) {
  const ca = hexRgb(a);
  const cb = hexRgb(b);
  const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
  return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
}

// Sky colours for the current moment, blending across phase boundaries.
function skyColors(g) {
  const c = CFG.colors;
  const t = g.cycleT;
  if (g.phase === 'day') return { top: c.skyDayTop, bottom: c.skyDayBottom, dark: 0 };
  if (g.phase === 'dusk') {
    const k = (t - CFG.dayLength) / CFG.duskLength;
    return { top: mixHex(c.skyDayTop, c.skyDuskTop, k), bottom: mixHex(c.skyDayBottom, c.skyDuskBottom, k), dark: 0.22 * k };
  }
  if (g.phase === 'night') return { top: c.skyNightTop, bottom: c.skyNightBottom, dark: 0.5 };
  const k = (t - CFG.dayLength - CFG.duskLength - CFG.nightLength) / CFG.dawnLength;
  return { top: mixHex(c.skyNightTop, c.skyDawnTop, k), bottom: mixHex(c.skyNightBottom, c.skyDawnBottom, k), dark: 0.5 * (1 - k) + 0.05 * k };
}

function drawSky(ctx, g) {
  const sky = skyColors(g);
  const grad = ctx.createLinearGradient(0, 0, 0, CFG.canvasH);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(1, sky.bottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CFG.canvasW, CFG.canvasH);
  if (g.phase === 'night' || g.phase === 'dawn') {
    ctx.fillStyle = '#ffffff';
    for (const s of STARS) {
      ctx.globalAlpha = 0.35 + 0.45 * Math.abs(Math.sin(g.elapsed * 0.7 + s.x));
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // Sun by day, moon by night, riding an arc across the sky.
  const arcT = g.cycleT / CFG.cycleLength;
  const sx = 90 + arcT * (CFG.canvasW - 180);
  const sy = 118 - Math.sin(arcT * Math.PI) * 62;
  if (g.phase === 'day' || g.phase === 'dusk') {
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(sx, sy, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 210, 62, 0.5)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(sx, sy, 40, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#f4f1de';
    ctx.beginPath();
    ctx.arc(sx, sy, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d8d2b8';
    ctx.beginPath();
    ctx.arc(sx - 8, sy - 4, 5, 0, Math.PI * 2);
    ctx.arc(sx + 7, sy + 7, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawIsland(ctx, g) {
  const c = CFG.colors;
  // Water with a couple of slow ripple rings.
  ctx.fillStyle = c.water;
  ctx.fillRect(0, 0, CFG.canvasW, CFG.canvasH);
  ctx.fillStyle = c.waterDeep;
  ctx.beginPath();
  ctx.ellipse(CFG.islandX, CFG.islandY + 40, CFG.islandRX + 70, CFG.islandRY + 60, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const rr = 560 + i * 26 + Math.sin(g.elapsed * 0.5 + i * 2) * 6;
    ctx.beginPath();
    ctx.ellipse(CFG.islandX, CFG.islandY + 40, rr, rr * 0.55, 0, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }
  // Sand ring, then grass.
  ctx.fillStyle = c.sand;
  ctx.beginPath();
  ctx.ellipse(CFG.islandX, CFG.islandY, CFG.islandRX, CFG.islandRY, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = c.grass;
  ctx.beginPath();
  ctx.ellipse(CFG.islandX, CFG.islandY, CFG.islandRX - 26, CFG.islandRY - 22, 0, 0, Math.PI * 2);
  ctx.fill();
  // Grass tufts and pebbles for texture.
  ctx.fillStyle = c.grassDark;
  for (let i = 0; i < 46; i++) {
    const h = Math.sin(i * 91.7 + 12.3) * 43758.5453;
    const fx = (h - Math.floor(h));
    const h2 = Math.sin(i * 57.1 + 88.9) * 12543.21;
    const fy = (h2 - Math.floor(h2));
    const x = CFG.islandX + (fx - 0.5) * 2 * (CFG.islandRX - 70);
    const y = CFG.islandY + (fy - 0.5) * 2 * (CFG.islandRY - 60);
    if (Math.hypot((x - CFG.islandX) / CFG.islandRX, (y - CFG.islandY) / CFG.islandRY) > 0.9) continue;
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawResource(ctx, g, r) {
  const c = CFG.colors;
  if (r.kind === 'tree') {
    if (r.hitsLeft <= 0) {
      ctx.fillStyle = '#6e5233';
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, 12, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    const sway = Math.sin(g.elapsed * 1.2 + r.sway) * 3;
    ctx.fillStyle = c.treeTrunk;
    ctx.fillRect(r.x - 4, r.y - 26, 8, 30);
    ctx.fillStyle = c.treeLeaf;
    ctx.beginPath();
    ctx.arc(r.x + sway, r.y - 40, 24 * r.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.treeLeafLight;
    ctx.beginPath();
    ctx.arc(r.x - 8 + sway, r.y - 48, 14 * r.size, 0, Math.PI * 2);
    ctx.arc(r.x + 10 + sway, r.y - 50, 11 * r.size, 0, Math.PI * 2);
    ctx.fill();
    if (r.hitsLeft < CFG.treeHits) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('x' + r.hitsLeft, r.x, r.y - 62);
    }
  } else if (r.kind === 'rock') {
    if (r.hitsLeft <= 0) return;
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(r.rot);
    ctx.fillStyle = c.rockDark;
    ctx.beginPath();
    ctx.moveTo(-20 * r.size, 6);
    ctx.lineTo(-12 * r.size, -14 * r.size);
    ctx.lineTo(8 * r.size, -16 * r.size);
    ctx.lineTo(20 * r.size, 4);
    ctx.lineTo(10 * r.size, 10);
    ctx.lineTo(-14 * r.size, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = c.rock;
    ctx.beginPath();
    ctx.moveTo(-14 * r.size, 2);
    ctx.lineTo(-8 * r.size, -10 * r.size);
    ctx.lineTo(6 * r.size, -11 * r.size);
    ctx.lineTo(12 * r.size, 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    if (r.hitsLeft < CFG.rockHits) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('x' + r.hitsLeft, r.x, r.y - 24);
    }
  } else {
    ctx.fillStyle = c.berryBush;
    ctx.beginPath();
    ctx.arc(r.x - 10, r.y - 6, 13 * r.size, 0, Math.PI * 2);
    ctx.arc(r.x + 10, r.y - 6, 13 * r.size, 0, Math.PI * 2);
    ctx.arc(r.x, r.y - 16, 14 * r.size, 0, Math.PI * 2);
    ctx.fill();
    if (r.berries > 0) {
      ctx.fillStyle = c.berry;
      for (let i = 0; i < r.berries * 2; i++) {
        const bx = r.x - 12 + (i % 4) * 8;
        const by = r.y - 18 + Math.floor(i / 4) * 9;
        ctx.beginPath();
        ctx.arc(bx, by, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawFire(ctx, g, f) {
  const c = CFG.colors;
  // Cold stone ring when the fuel is gone.
  ctx.fillStyle = c.rockDark;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(f.x + Math.cos(a) * 22, f.y + Math.sin(a) * 9, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  if (f.fuel <= 0) return;
  ctx.strokeStyle = '#7a5230';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(f.x - 12, f.y + 2);
  ctx.lineTo(f.x + 12, f.y - 4);
  ctx.moveTo(f.x + 12, f.y + 2);
  ctx.lineTo(f.x - 12, f.y - 4);
  ctx.stroke();
  const fl = Math.sin(g.elapsed * 11 + f.x) * 3 + Math.sin(g.elapsed * 23) * 2;
  const flame = (w, h, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(f.x - w, f.y - 4);
    ctx.quadraticCurveTo(f.x - w * 0.7, f.y - h * 0.7, f.x, f.y - h + fl);
    ctx.quadraticCurveTo(f.x + w * 0.7, f.y - h * 0.7, f.x + w, f.y - 4);
    ctx.closePath();
    ctx.fill();
  };
  flame(15, 34, c.fireEdge);
  flame(11, 26, c.fireMid);
  flame(6, 17, c.fireCore);
  // Fuel bar above the fire.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(f.x - 22, f.y - 52, 44, 6);
  ctx.fillStyle = '#ffb13e';
  ctx.fillRect(f.x - 21, f.y - 51, 42 * Math.min(1, f.fuel / CFG.fireFuelSeconds), 4);
}

function drawTrap(ctx, t) {
  ctx.strokeStyle = '#4c8a3f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.5;
    const x = t.x + Math.cos(a) * 16;
    const y = t.y + Math.sin(a) * 10;
    ctx.moveTo(t.x + (i - 2) * 7, t.y + 4);
    ctx.lineTo(x, y - 8);
  }
  ctx.stroke();
  ctx.fillStyle = '#3f7034';
  ctx.beginPath();
  ctx.ellipse(t.x, t.y + 4, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawWolf(ctx, g, w) {
  const c = CFG.colors;
  ctx.save();
  ctx.translate(w.x, w.y);
  const dir = w.x < CFG.islandX ? 1 : -1;
  ctx.scale(dir, 1);
  // Tail.
  ctx.strokeStyle = c.wolfDark;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-18, -8);
  ctx.quadraticCurveTo(-30, -14 - Math.sin(g.elapsed * 3 + w.x) * 3, -26, -2);
  ctx.stroke();
  // Body and head.
  ctx.fillStyle = w.flashT > 0 ? '#ffffff' : c.wolfFur;
  ctx.beginPath();
  ctx.ellipse(0, -10, 24, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(20, -16, 11, 0, Math.PI * 2);
  ctx.fill();
  // Ears and snout.
  ctx.fillStyle = w.flashT > 0 ? '#ffffff' : c.wolfDark;
  ctx.beginPath();
  ctx.moveTo(14, -24);
  ctx.lineTo(17, -34);
  ctx.lineTo(22, -25);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = w.flashT > 0 ? '#ffffff' : c.wolfFur;
  ctx.beginPath();
  ctx.moveTo(28, -18);
  ctx.lineTo(38, -14);
  ctx.lineTo(28, -10);
  ctx.closePath();
  ctx.fill();
  // Legs, mid-stride.
  ctx.strokeStyle = c.wolfDark;
  ctx.lineWidth = 4;
  const step = Math.sin(g.elapsed * 8 + w.y) * 4;
  ctx.beginPath();
  ctx.moveTo(-12, -2);
  ctx.lineTo(-12 + step, 8);
  ctx.moveTo(10, -2);
  ctx.lineTo(10 - step, 8);
  ctx.stroke();
  // Glowing eye.
  ctx.fillStyle = c.wolfEye;
  ctx.beginPath();
  ctx.arc(23, -18, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Health pips above a wounded wolf.
  if (w.hp < CFG.wolfHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(w.x - 18, w.y - 44, 36, 5);
    ctx.fillStyle = '#ff5340';
    ctx.fillRect(w.x - 17, w.y - 43, 34 * (w.hp / CFG.wolfHp), 3);
  }
}

function drawPlayer(ctx, g) {
  const p = g.player;
  const c = CFG.colors;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 3 : Math.sin(g.elapsed * 2) * 1.2;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 16, 20, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(p.x, p.y - bob);
  ctx.scale(p.facing, 1);
  if (p.hurtT > 0 && Math.floor(g.elapsed * 20) % 2 === 0) ctx.globalAlpha = 0.45;
  // Legs.
  const step = p.moving ? Math.sin(p.walkPhase) * 6 : 0;
  ctx.fillStyle = c.playerPants;
  ctx.fillRect(-9, 2 + Math.max(0, step * 0.4), 7, 14);
  ctx.fillRect(2, 2 + Math.max(0, -step * 0.4), 7, 14);
  // Body.
  ctx.fillStyle = c.playerShirt;
  ctx.beginPath();
  ctx.roundRect(-13, -14, 26, 20, 8);
  ctx.fill();
  // Arm + axe, swinging when the timer runs.
  const armAngle = p.swingT > 0
    ? -1.9 + (1 - p.swingT / CFG.swingCooldown) * 2.6
    : 0.5 + Math.sin(g.elapsed * 2) * 0.08;
  ctx.save();
  ctx.translate(10, -8);
  ctx.rotate(armAngle);
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(20, -4);
  ctx.stroke();
  ctx.fillStyle = '#b9c2cc';
  ctx.beginPath();
  ctx.moveTo(20, -12);
  ctx.lineTo(30, -6);
  ctx.lineTo(20, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Big bean head.
  ctx.fillStyle = c.playerSkin;
  ctx.beginPath();
  ctx.arc(0, -28, 15, 0, Math.PI * 2);
  ctx.fill();
  // Hair.
  ctx.fillStyle = c.playerHair;
  ctx.beginPath();
  ctx.arc(0, -31, 15, Math.PI * 1.05, Math.PI * 1.95);
  ctx.fill();
  ctx.fillRect(-15, -34, 30, 5);
  // Eyes and mouth.
  ctx.fillStyle = '#222';
  const worried = g.phase === 'night' || p.hp < 35;
  ctx.beginPath();
  ctx.arc(5, -28, worried ? 2.4 : 1.8, 0, Math.PI * 2);
  ctx.arc(11, -28, worried ? 2.4 : 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  if (worried) ctx.arc(8, -20, 3, Math.PI, 0);
  else ctx.arc(8, -22, 3, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

// Night darkness with warm holes where the fires burn.
function drawDarkness(ctx, g) {
  const sky = skyColors(g);
  if (sky.dark <= 0.01) return;
  ctx.fillStyle = 'rgba(6, 10, 38,' + sky.dark.toFixed(2) + ')';
  ctx.fillRect(0, 0, CFG.canvasW, CFG.canvasH);
  ctx.globalCompositeOperation = 'lighter';
  for (const f of g.fires) {
    if (f.fuel <= 0) continue;
    const grad = ctx.createRadialGradient(f.x, f.y - 8, 10, f.x, f.y - 8, CFG.fireLightRadius);
    grad.addColorStop(0, 'rgba(255, 170, 60, 0.34)');
    grad.addColorStop(1, 'rgba(255, 170, 60, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(f.x, f.y - 8, CFG.fireLightRadius, 0, Math.PI * 2);
    ctx.fill();
  }
  const p = g.player;
  const pg = ctx.createRadialGradient(p.x, p.y - 10, 6, p.x, p.y - 10, CFG.playerLightRadius);
  pg.addColorStop(0, 'rgba(255, 220, 140, 0.16)');
  pg.addColorStop(1, 'rgba(255, 220, 140, 0)');
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.arc(p.x, p.y - 10, CFG.playerLightRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}

function bar(ctx, x, y, w, h, frac, color, label, text) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x + 2, y + 2, (w - 4) * Math.max(0, Math.min(1, frac)), h - 4);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 6, y + h / 2 + 4);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 6, y + h / 2 + 4);
  ctx.textAlign = 'left';
}

function drawHud(ctx, g) {
  const c = CFG.colors;
  const p = g.player;
  // Top-left vitals.
  ctx.fillStyle = c.uiPanel;
  ctx.beginPath();
  ctx.roundRect(14, 12, 300, 74, 10);
  ctx.fill();
  bar(ctx, 26, 22, 276, 22, p.hp / CFG.hpMax, p.hp < 35 ? c.hpLow : c.hpGood, 'NYAWA', Math.ceil(p.hp) + '');
  bar(ctx, 26, 52, 276, 22, p.hunger / CFG.hungerMax, c.hungerBar, 'LAPAR', Math.ceil(p.hunger) + '');

  // Top-centre: day, sun/moon dial, nights survived.
  ctx.fillStyle = c.uiPanel;
  ctx.beginPath();
  ctx.roundRect(CFG.canvasW / 2 - 150, 12, 300, 74, 10);
  ctx.fill();
  ctx.fillStyle = c.uiText;
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'center';
  const phaseName = { day: 'SIANG', dusk: 'SENJA', night: 'MALAM', dawn: 'FAJAR' }[g.phase];
  ctx.fillText('HARI ' + g.day + '  •  ' + phaseName, CFG.canvasW / 2, 36);
  // Dial arc with a sun/moon dot riding it.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(CFG.canvasW / 2, 74, 26, Math.PI, 0);
  ctx.stroke();
  const da = Math.PI + (g.cycleT / CFG.cycleLength) * Math.PI;
  const dx = CFG.canvasW / 2 + Math.cos(da) * 26;
  const dy = 74 + Math.sin(da) * 26;
  ctx.fillStyle = g.phase === 'night' ? '#f4f1de' : c.uiAccent;
  ctx.beginPath();
  ctx.arc(dx, dy, 7, 0, Math.PI * 2);
  ctx.fill();
  // Moon icons for the three nights to survive.
  for (let i = 0; i < CFG.nightsToWin; i++) {
    ctx.fillStyle = i < g.nightsSurvived ? c.uiAccent : 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(CFG.canvasW / 2 + 92 + i * 22, 66, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = 'left';

  // Top-right: controls reminder.
  ctx.fillStyle = c.uiPanel;
  ctx.beginPath();
  ctx.roundRect(CFG.canvasW - 264, 12, 250, 74, 10);
  ctx.fill();
  ctx.fillStyle = c.uiText;
  ctx.font = '12px sans-serif';
  ctx.fillText('WASD gerak  •  Klik: kapak / kumpul', CFG.canvasW - 252, 32);
  ctx.fillText('1 api  2 duri  3 masak  4 perban', CFG.canvasW - 252, 50);
  ctx.fillText('E makan  •  Q perban  •  P jeda  •  M bisu', CFG.canvasW - 252, 68);

  // Bottom hotbar: the six things that keep you alive.
  const slots = [
    ['Kayu', g.inv.wood, '#a9804e'],
    ['Batu', g.inv.stone, '#9aa0a8'],
    ['Berry', g.inv.berry, '#e23b3b'],
    ['Dg mentah', g.inv.rawMeat, '#c96f4a'],
    ['Dg matang', g.inv.cookedMeat, '#8a5a2b'],
    ['Perban', g.inv.bandage, '#f4f1de'],
  ];
  const slotW = 96;
  const totalW = slots.length * slotW + (slots.length - 1) * 8;
  let sx = (CFG.canvasW - totalW) / 2;
  const sy = CFG.canvasH - 58;
  slots.forEach((s, i) => {
    ctx.fillStyle = c.uiPanel;
    ctx.beginPath();
    ctx.roundRect(sx, sy, slotW, 44, 8);
    ctx.fill();
    ctx.fillStyle = s[2];
    ctx.beginPath();
    ctx.arc(sx + 16, sy + 22, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.uiText;
    ctx.font = '11px sans-serif';
    ctx.fillText(s[0], sx + 28, sy + 18);
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('x' + s[1], sx + 28, sy + 36);
    if (i === 0) {
      ctx.fillStyle = c.uiAccent;
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText('1-4 craft', sx + 4, sy - 6);
    }
    sx += slotW + 8;
  });

  // Hint message, centre-bottom above the hotbar.
  if (g.messageT > 0 && g.message) {
    ctx.globalAlpha = Math.min(1, g.messageT);
    ctx.fillStyle = c.uiPanel;
    const w = ctx.measureText(g.message).width + 28;
    ctx.beginPath();
    ctx.roundRect((CFG.canvasW - w) / 2, CFG.canvasH - 108, w, 30, 8);
    ctx.fill();
    ctx.fillStyle = c.uiText;
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(g.message, CFG.canvasW / 2, CFG.canvasH - 88);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }
}

function drawFloatingTexts(ctx, g) {
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  for (const f of g.floats) {
    ctx.globalAlpha = Math.min(1, f.ttl);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8, 14, 28, 0.82)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 210, 62, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.stroke();
}

function drawTitle(ctx, g) {
  ctx.fillStyle = 'rgba(6, 10, 30, 0.45)';
  ctx.fillRect(0, 0, CFG.canvasW, CFG.canvasH);
  panel(ctx, 290, 110, 700, 480);
  ctx.textAlign = 'center';
  ctx.fillStyle = CFG.colors.uiAccent;
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('EMBERFALL', CFG.canvasW / 2, 200);
  ctx.fillStyle = '#fff';
  ctx.font = '20px sans-serif';
  ctx.fillText('Terdampar di pulau kecil. Bertahanlah 3 malam.', CFG.canvasW / 2, 240);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#d7e3f2';
  const lines = [
    'Siang: kumpulkan kayu, batu, dan berry — klik pohon, batu, dan semak.',
    'Senja: bangun api unggun (1) dan perangkap duri (2).',
    'Malam: serigala mengitari cahaya apimu. Mereka takut pada api.',
    'Makan dengan E. Masak daging di dekat api (3). Perban dengan Q.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, CFG.canvasW / 2, 292 + i * 30));
  ctx.fillStyle = CFG.colors.uiAccent;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('Tekan SPASI untuk mulai', CFG.canvasW / 2, 470);
  ctx.fillStyle = '#9fb2cc';
  ctx.font = '14px sans-serif';
  ctx.fillText('WASD / panah gerak  •  Klik ayun kapak  •  P jeda  •  M bisu', CFG.canvasW / 2, 510);
  ctx.fillText('Seed ' + g.seed + '  •  EMBERFALL — game survival original', CFG.canvasW / 2, 540);
  ctx.textAlign = 'left';
}

function drawEnd(ctx, g, won) {
  ctx.fillStyle = won ? 'rgba(20, 50, 20, 0.55)' : 'rgba(50, 10, 10, 0.6)';
  ctx.fillRect(0, 0, CFG.canvasW, CFG.canvasH);
  panel(ctx, 340, 150, 600, 400);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#7ed957' : '#ff6b5e';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText(won ? 'KAMU BERTAHAN!' : 'KAMU TIDAK BERTAHAN', CFG.canvasW / 2, 240);
  ctx.fillStyle = '#fff';
  ctx.font = '19px sans-serif';
  ctx.fillText(
    won ? 'Tiga malam berlalu. Fajar keempat milikmu.' : 'Nyawamu habis di pulau ini. Coba lagi, lebih siap.',
    CFG.canvasW / 2, 282,
  );
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#d7e3f2';
  const s = g.stats;
  const rows = [
    'Hari dicapai: ' + g.day + '  •  Malam dilewati: ' + g.nightsSurvived,
    'Terkumpul: ' + s.gathered + '  •  Dibangun: ' + s.built,
    'Serigala dikalahkan: ' + s.wolvesKilled + '  •  Makanan dimakan: ' + s.eaten,
  ];
  rows.forEach((r, i) => ctx.fillText(r, CFG.canvasW / 2, 332 + i * 30));
  ctx.fillStyle = CFG.colors.uiAccent;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('Tekan SPASI untuk main lagi', CFG.canvasW / 2, 470);
  ctx.textAlign = 'left';
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(6, 10, 30, 0.55)';
  ctx.fillRect(0, 0, CFG.canvasW, CFG.canvasH);
  panel(ctx, 440, 280, 400, 140);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('JEDA', CFG.canvasW / 2, 336);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#d7e3f2';
  ctx.fillText('Tekan P untuk lanjut', CFG.canvasW / 2, 374);
  ctx.textAlign = 'left';
}

// One full frame: world, darkness, effects, HUD, then any screen overlay.
function drawGame(ctx, g) {
  drawSky(ctx, g);
  drawIsland(ctx, g);
  const sorted = g.resources.slice().sort((a, b) => a.y - b.y);
  for (const r of sorted) drawResource(ctx, g, r);
  for (const t of g.traps) drawTrap(ctx, t);
  for (const f of g.fires) drawFire(ctx, g, f);
  const actors = [];
  for (const w of g.wolves) actors.push({ y: w.y, kind: 'wolf', w });
  actors.push({ y: g.player.y, kind: 'player' });
  actors.sort((a, b) => a.y - b.y);
  for (const a of actors) {
    if (a.kind === 'wolf') drawWolf(ctx, g, a.w);
    else drawPlayer(ctx, g);
  }
  for (const pt of g.particles) {
    ctx.globalAlpha = Math.max(0, pt.ttl * 2);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawDarkness(ctx, g);
  drawFloatingTexts(ctx, g);
  if (g.screen === 'play' || g.screen === 'pause') drawHud(ctx, g);
  if (g.screen === 'title') drawTitle(ctx, g);
  if (g.screen === 'win') drawEnd(ctx, g, true);
  if (g.screen === 'lose') drawEnd(ctx, g, false);
  if (g.screen === 'pause') drawPause(ctx);
}
