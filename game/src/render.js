// Drawing only: the world's state and the current screen in, pixels out. A camera follows the
// player across the 1920x1280 island inside the 1280x720 window, the margin filled with the
// backdrop colour. Flat shapes, canvas text for the HUD and the panels. Night is a dark overlay
// with light cut out around the player and every lit campfire, so the firelight is the safe place
// the screenshots show.
import { DAY, FIRE, FONT, PALETTE, PLAYER, VIEW, WOLF, WORLD } from './config.js';
import { BUSH, ROCK, TREE } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const CYCLE = DAY.day + DAY.dusk + DAY.night + DAY.dawn;
const ISLAND = { x: WORLD.width / 2, y: WORLD.height / 2, rx: 880, ry: 560 };
const SAND = { rx: 760, ry: 470 };

function ellipsePath(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  // The night's dark is painted here, with its light punched out, then drawn over the scene:
  // punching holes in the main canvas would erase the island itself.
  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = VIEW.width;
  nightCanvas.height = VIEW.height;
  const view = { scale: 1, x: 0, y: 0 };
  const cam = { x: 0, y: 0 };
  const dayLabel = cachedLabel('Day ');
  const scoreLabel = cachedLabel('Nights survived ');
  const bestLabel = cachedLabel('Best: ');

  // Fixed speckles so the grass and sand read as ground, not flat colour.
  const speckles = [];
  {
    let a = 123456789;
    const rnd = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < 420; i += 1) {
      const ang = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd());
      speckles.push({
        x: ISLAND.x + Math.cos(ang) * SAND.rx * r,
        y: ISLAND.y + Math.sin(ang) * SAND.ry * r,
        r: 1 + rnd() * 2.5,
        light: rnd() > 0.5,
      });
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    ctx.font = fonts.get(size);
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = baseline || 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function bar(x, y, w, h, frac, fill, back) {
    ctx.fillStyle = back;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
  }

  function drawGround(state, time) {
    // Water, with slow travelling bands.
    ctx.fillStyle = PALETTE.waterDeep;
    ctx.fillRect(cam.x - 40, cam.y - 40, VIEW.width + 80, VIEW.height + 80);
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i += 1) {
      const y = cam.y + ((time * 12 + i * 140) % (VIEW.height + 160)) - 80;
      ctx.beginPath();
      ctx.moveTo(cam.x - 40, y);
      ctx.bezierCurveTo(cam.x + 300, y + 14, cam.x + 700, y - 14, cam.x + VIEW.width + 40, y);
      ctx.stroke();
    }
    // Sand ring, then grass.
    ctx.fillStyle = PALETTE.sand;
    ellipsePath(ctx, ISLAND.x, ISLAND.y, ISLAND.rx, ISLAND.ry);
    ctx.fill();
    ctx.fillStyle = PALETTE.grass;
    ellipsePath(ctx, ISLAND.x, ISLAND.y, SAND.rx, SAND.ry);
    ctx.fill();
    for (const s of speckles) {
      if (s.x < cam.x - 10 || s.x > cam.x + VIEW.width + 10 || s.y < cam.y - 10 || s.y > cam.y + VIEW.height + 10) continue;
      ctx.fillStyle = s.light ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const p of state.pebbles) {
      ctx.fillStyle = PALETTE.sandDark;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const f of state.flowers) {
      const colors = ['#ff8fb2', '#ffd23f', '#c9a7ff'];
      ctx.fillStyle = colors[f.kind];
      ctx.beginPath();
      ctx.arc(f.x, f.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTree(tree, time) {
    const sway = Math.sin(time * 1.3 + tree.sway) * 3;
    const shake = tree.shake > 0 ? Math.sin(time * 40) * tree.shake * 14 : 0;
    const x = tree.x + shake;
    ctx.fillStyle = PALETTE.treeTrunk;
    ctx.fillRect(x - 5, tree.y - 6, 10, 26);
    ctx.fillStyle = PALETTE.treeLeaf;
    ctx.beginPath();
    ctx.arc(x + sway, tree.y - 26, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.treeLeafLight;
    ctx.beginPath();
    ctx.arc(x - 10 + sway, tree.y - 34, 15, 0, Math.PI * 2);
    ctx.arc(x + 12 + sway, tree.y - 32, 13, 0, Math.PI * 2);
    ctx.fill();
    if (tree.hits < TREE.hits) {
      ctx.fillStyle = '#fff';
      ctx.font = `bold 15px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('×'.repeat(TREE.hits - tree.hits), x, tree.y - 52);
    }
  }

  function drawRock(rock) {
    const shake = rock.shake > 0 ? Math.sin(performance.now() * 0.04) * rock.shake * 8 : 0;
    ctx.save();
    ctx.translate(rock.x + shake, rock.y);
    ctx.rotate(rock.rot);
    ctx.fillStyle = PALETTE.rockDark;
    ctx.beginPath();
    ctx.moveTo(-20, 8);
    ctx.lineTo(-12, -14);
    ctx.lineTo(8, -18);
    ctx.lineTo(20, 2);
    ctx.lineTo(12, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.rock;
    ctx.beginPath();
    ctx.moveTo(-14, 4);
    ctx.lineTo(-8, -10);
    ctx.lineTo(8, -12);
    ctx.lineTo(14, 2);
    ctx.lineTo(6, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    if (rock.hits < ROCK.hits) {
      ctx.fillStyle = '#fff';
      ctx.font = `bold 15px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('×'.repeat(ROCK.hits - rock.hits), rock.x, rock.y - 28);
    }
  }

  function drawBush(bush, time) {
    const sway = Math.sin(time * 1.6 + bush.sway) * 2;
    ctx.fillStyle = PALETTE.berryLeaf;
    ctx.beginPath();
    ctx.arc(bush.x - 8 + sway, bush.y - 4, 12, 0, Math.PI * 2);
    ctx.arc(bush.x + 8 + sway, bush.y - 6, 13, 0, Math.PI * 2);
    ctx.arc(bush.x + sway, bush.y + 4, 12, 0, Math.PI * 2);
    ctx.fill();
    if (bush.berries > 0) {
      ctx.fillStyle = PALETTE.berry;
      for (let i = 0; i < bush.berries; i += 1) {
        ctx.beginPath();
        ctx.arc(bush.x - 10 + i * 10 + sway, bush.y - 8 + (i % 2) * 6, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawFire(fire, time, player, fires) {
    const flick = 1 + Math.sin(time * 11 + fire.flicker) * 0.12 + Math.sin(time * 23 + fire.flicker * 2) * 0.08;
    ctx.fillStyle = 'rgba(255,180,60,0.14)';
    ctx.beginPath();
    ctx.arc(fire.x, fire.y - 8, 70 * flick, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.fireStone;
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(fire.x + Math.cos(a) * 20, fire.y + Math.sin(a) * 12, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = PALETTE.fireLog;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(fire.x - 12, fire.y + 4);
    ctx.lineTo(fire.x + 12, fire.y - 4);
    ctx.moveTo(fire.x + 12, fire.y + 4);
    ctx.lineTo(fire.x - 12, fire.y - 4);
    ctx.stroke();
    if (fire.fuel > 0) {
      ctx.fillStyle = PALETTE.flameOuter;
      ctx.beginPath();
      ctx.moveTo(fire.x - 10 * flick, fire.y);
      ctx.quadraticCurveTo(fire.x - 13 * flick, fire.y - 26 * flick, fire.x, fire.y - 34 * flick);
      ctx.quadraticCurveTo(fire.x + 13 * flick, fire.y - 26 * flick, fire.x + 10 * flick, fire.y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.flameInner;
      ctx.beginPath();
      ctx.moveTo(fire.x - 5 * flick, fire.y);
      ctx.quadraticCurveTo(fire.x - 6 * flick, fire.y - 14 * flick, fire.x, fire.y - 20 * flick);
      ctx.quadraticCurveTo(fire.x + 6 * flick, fire.y - 14 * flick, fire.x + 5 * flick, fire.y);
      ctx.closePath();
      ctx.fill();
      // Fuel bar.
      bar(fire.x - 22, fire.y + 18, 44, 5, fire.fuel / FIRE.fuelMax, PALETTE.flameInner, 'rgba(0,0,0,0.5)');
    } else if (player && Math.hypot(player.x - fire.x, player.y - fire.y) < 220) {
      // A cold ring under a fresh fire reads as a bug, not a hint: stay quiet when a lit
      // fire is right next to this one.
      const litNear = fires.some((f) => f !== fire && f.fuel > 0 && Math.hypot(f.x - fire.x, f.y - fire.y) < 150);
      if (!litNear) {
        ctx.fillStyle = PALETTE.muted;
        ctx.font = `12px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText('Out of fuel — click with wood', fire.x, fire.y + 48);
      }
    }
  }

  function drawSpikes(spike) {
    ctx.fillStyle = PALETTE.spike;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(spike.x + i * 14 - 7, spike.y + 10);
      ctx.lineTo(spike.x + i * 14, spike.y - 16);
      ctx.lineTo(spike.x + i * 14 + 7, spike.y + 10);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawWolf(wolf, time, night) {
    const bob = Math.sin(time * 6 + wolf.x * 0.05) * 2;
    const flash = wolf.flash > 0;
    ctx.fillStyle = flash ? '#ff8a80' : PALETTE.wolfDark;
    ctx.beginPath();
    ctx.ellipse(wolf.x, wolf.y - 6 + bob, 20, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(wolf.x + 16, wolf.y - 12 + bob, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(wolf.x + 10, wolf.y - 20 + bob);
    ctx.lineTo(wolf.x + 13, wolf.y - 28 + bob);
    ctx.lineTo(wolf.x + 17, wolf.y - 20 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(wolf.x + 18, wolf.y - 20 + bob);
    ctx.lineTo(wolf.x + 21, wolf.y - 28 + bob);
    ctx.lineTo(wolf.x + 25, wolf.y - 19 + bob);
    ctx.closePath();
    ctx.fill();
    // Tail.
    ctx.strokeStyle = flash ? '#ff8a80' : PALETTE.wolfDark;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(wolf.x - 18, wolf.y - 8 + bob);
    ctx.quadraticCurveTo(wolf.x - 30, wolf.y - 14 + bob, wolf.x - 26, wolf.y - 22 + bob);
    ctx.stroke();
    // Eyes glow at night.
    ctx.fillStyle = night ? PALETTE.wolfEye : '#1a1d24';
    ctx.beginPath();
    ctx.arc(wolf.x + 19, wolf.y - 14 + bob, 2.4, 0, Math.PI * 2);
    ctx.arc(wolf.x + 23, wolf.y - 13 + bob, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayer(player, time) {
    const blink = player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0;
    if (blink) return;
    const walk = Math.sin(time * 10) * 2;
    const x = player.x;
    const y = player.y;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(x, y + 16, 15, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak.
    ctx.fillStyle = PALETTE.playerCloak;
    ctx.beginPath();
    ctx.moveTo(x, y - 18 + walk * 0.4);
    ctx.quadraticCurveTo(x - 14, y + 14, x - 11, y + 16);
    ctx.lineTo(x + 11, y + 16);
    ctx.quadraticCurveTo(x + 14, y + 14, x, y - 18 + walk * 0.4);
    ctx.closePath();
    ctx.fill();
    // Hood + face.
    ctx.fillStyle = PALETTE.playerHood;
    ctx.beginPath();
    ctx.arc(x, y - 14 + walk * 0.4, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.playerSkin;
    ctx.beginPath();
    ctx.arc(x + player.faceX * 3, y - 13 + walk * 0.4 + player.faceY * 2, 6.5, 0, Math.PI * 2);
    ctx.fill();
    // Axe, raised while swinging.
    const swing = player.swing > 0 ? (1 - player.swing / PLAYER.swingCooldown) : 0;
    const ang = Math.atan2(player.faceY, player.faceX) + (player.swing > 0 ? -1.2 + swing * 2.2 : -0.5);
    ctx.save();
    ctx.translate(x, y - 2);
    ctx.rotate(ang);
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(24, 0);
    ctx.stroke();
    ctx.fillStyle = '#c8cfd6';
    ctx.beginPath();
    ctx.moveTo(24, -7);
    ctx.lineTo(34, 0);
    ctx.lineTo(24, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.font = `bold 16px ${FONT}`;
    ctx.textAlign = 'center';
    for (const f of state.floaters) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  function nightOverlay(state, phaseName) {
    if (phaseName !== 'night' && phaseName !== 'dusk') return;
    const alpha = phaseName === 'night' ? 0.78 : 0.35;
    // The dark is painted on its own canvas and the light is punched out of it there:
    // punching holes in the main canvas would erase the island itself.
    const nctx = nightCanvas.getContext('2d');
    nctx.setTransform(1, 0, 0, 1, 0, 0);
    nctx.clearRect(0, 0, VIEW.width, VIEW.height);
    nctx.fillStyle = `rgba(6,10,24,${alpha})`;
    nctx.fillRect(0, 0, VIEW.width, VIEW.height);
    nctx.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r) => {
      const g = nctx.createRadialGradient(x, y, r * 0.15, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.75, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      nctx.fillStyle = g;
      nctx.beginPath();
      nctx.arc(x, y, r, 0, Math.PI * 2);
      nctx.fill();
    };
    hole(state.player.x - cam.x, state.player.y - cam.y, 110);
    for (const fire of state.fires) if (fire.fuel > 0) hole(fire.x - cam.x, fire.y - cam.y, FIRE.lightRadius);
    nctx.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    ctx.drawImage(nightCanvas, 0, 0);
    ctx.restore();
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    // A warm tint inside the firelight, drawn after the dark.
    for (const fire of state.fires) {
      if (fire.fuel <= 0) continue;
      const g = ctx.createRadialGradient(fire.x, fire.y, 10, fire.x, fire.y, FIRE.lightRadius);
      g.addColorStop(0, 'rgba(255,170,60,0.20)');
      g.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fire.x, fire.y, FIRE.lightRadius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHud(state, phaseName) {
    const p = state.player;
    ctx.textBaseline = 'alphabetic';
    // Top-left: health and hunger, icon + bar + number on one row each.
    ctx.fillStyle = 'rgba(13,21,32,0.55)';
    ctx.fillRect(14, 12, 300, 84);
    text('♥', 26, 36, 20, PALETTE.health, 'left');
    bar(52, 22, 200, 14, p.health / PLAYER.maxHealth, PALETTE.health, 'rgba(0,0,0,0.5)');
    text(String(Math.round(p.health)), 296, 36, 15, PALETTE.text, 'right');
    text('🍖', 26, 70, 18, PALETTE.hunger, 'left');
    bar(52, 56, 200, 14, p.hunger / PLAYER.maxHunger, PALETTE.hunger, 'rgba(0,0,0,0.5)');
    text(String(Math.round(p.hunger)), 296, 70, 15, PALETTE.text, 'right');
    // Top-center: day and time dial.
    ctx.fillStyle = 'rgba(13,21,32,0.55)';
    ctx.fillRect(VIEW.width / 2 - 130, 12, 260, 64);
    text(dayLabel(state.day), VIEW.width / 2, 38, 22, PALETTE.text, 'center');
    const dialX = VIEW.width / 2;
    const dialY = 62;
    ctx.strokeStyle = PALETTE.muted;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dialX, dialY, 12, Math.PI, 0);
    ctx.stroke();
    const t = (state.clock % CYCLE) / CYCLE;
    const ang = Math.PI + t * Math.PI;
    const sx = dialX + Math.cos(ang) * 12;
    const sy = dialY + Math.sin(ang) * 12;
    ctx.fillStyle = phaseName === 'night' ? '#cfd6e4' : PALETTE.gold;
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.fill();
    text(phaseName === 'night' ? 'NIGHT — stay in the firelight' : phaseName === 'dusk' ? 'DUSK — night is coming' : phaseName === 'dawn' ? 'DAWN — you survived the night' : 'DAY — gather and build', VIEW.width / 2, 96, 14, phaseName === 'night' ? '#ffb3ab' : PALETTE.text, 'center');
    // Top-right: nights survived.
    ctx.fillStyle = 'rgba(13,21,32,0.55)';
    ctx.fillRect(VIEW.width - 214, 12, 200, 64);
    text('Nights', VIEW.width - 204, 36, 16, PALETTE.muted, 'left');
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < state.nightsSurvived ? PALETTE.gold : 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(VIEW.width - 150 + i * 34, 52, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0d1520';
      ctx.beginPath();
      ctx.arc(VIEW.width - 146 + i * 34, 49, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    // Bottom: inventory hotbar.
    const slots = [
      { label: '🪵 Wood', n: state.inv.wood },
      { label: '🪨 Stone', n: state.inv.stone },
      { label: '🫐 Berries', n: state.inv.berries },
      { label: '🥩 Raw', n: state.inv.raw },
      { label: '🍖 Cooked', n: state.inv.cooked },
    ];
    const bw = 118;
    const bx = (VIEW.width - slots.length * (bw + 8)) / 2;
    const by = VIEW.height - 52;
    for (let i = 0; i < slots.length; i += 1) {
      const x = bx + i * (bw + 8);
      ctx.fillStyle = 'rgba(13,21,32,0.65)';
      ctx.fillRect(x, by, bw, 40);
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, by, bw, 40);
      text(slots[i].label, x + 8, by + 17, 14, PALETTE.text, 'left');
      text(String(slots[i].n), x + bw - 10, by + 32, 18, PALETTE.gold, 'right');
    }
    // Craft hints on a dark pill so they read over sand and water alike.
    const hint = '1 Campfire (5🪵 3🪨)   2 Spikes (4🪵)   3 Cook near fire   4 Bandage (2🫐)   E Eat   P Pause   M Sound';
    ctx.font = `14px ${FONT}`;
    const hintW = ctx.measureText(hint).width;
    ctx.fillStyle = 'rgba(13,21,32,0.65)';
    ctx.fillRect(VIEW.width / 2 - hintW / 2 - 12, VIEW.height - 82, hintW + 24, 24);
    text(hint, VIEW.width / 2, VIEW.height - 64, 14, PALETTE.muted, 'center');
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const lineH = 30;
    const height = 150 + lines.length * lineH + 70;
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x, y, width, height);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, width, height);
    text(title, VIEW.width / 2, y + 64, 44, accent || PALETTE.text, 'center');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], VIEW.width / 2, y + 118 + i * lineH, 20, PALETTE.muted, 'center');
    }
    text(prompt, VIEW.width / 2, y + height - 30, 22, PALETTE.gold, 'center');
  }

  const TITLE_LINES = [
    'You washed up on a wild island. Three long nights are coming.',
    'Chop trees, mine stone, pick berries. Build a campfire before dark —',
    'wolves will not step into its light. Survive 3 nights to win.',
    'Move: WASD / arrows   •   Click: chop, mine, pick, fight',
    '1 Campfire   2 Spikes   3 Cook (near fire)   4 Bandage   E Eat',
    '',
  ];
  const PAUSED_LINES = ['The island waits for you.'];
  const WIN_LINES = ['', '', '', ''];
  const OVER_LINES = ['', '', '', ''];

  /** Paint one frame: the island, then the HUD or a panel for the screen the game is on. */
  function draw(world, screen, best, time) {
    const state = world.state;
    const phaseName = world.phase().name;
    const night = phaseName === 'night';
    cam.x = Math.max(0, Math.min(WORLD.width - VIEW.width, state.player.x - VIEW.width / 2));
    cam.y = Math.max(0, Math.min(WORLD.height - VIEW.height, state.player.y - VIEW.height / 2));

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    // World space, translated by the camera.
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    drawGround(state, time);
    for (const tree of state.trees) drawTree(tree, time);
    for (const rock of state.rocks) drawRock(rock);
    for (const bush of state.bushes) drawBush(bush, time);
    for (const spike of state.spikes) drawSpikes(spike);
    for (const fire of state.fires) drawFire(fire, time, state.player, state.fires);
    // Wolves behind the player when they are above, in front when below: draw sorted by y.
    const actors = [];
    for (const wolf of state.wolves) actors.push({ y: wolf.y, draw: () => drawWolf(wolf, time, night) });
    actors.push({ y: state.player.y, draw: () => drawPlayer(state.player, time) });
    actors.sort((a, b) => a.y - b.y);
    for (const a of actors) a.draw();
    drawParticles(state);
    nightOverlay(state, phaseName);
    ctx.restore();

    // Screen space: HUD, then panels.
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[5] = best > 0 ? bestLabel(best) : '';
      drawPanel('EMBERFALL', TITLE_LINES, 'Press Space or click to begin', PALETTE.gold);
      return;
    }
    drawHud(state, phaseName);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_WIN) {
      WIN_LINES[0] = scoreLabel(state.nightsSurvived);
      WIN_LINES[1] = `Wood gathered ${state.stats.wood}   •   Wolves slain ${state.stats.wolves}`;
      WIN_LINES[2] = `Things crafted ${state.stats.crafted}   •   Meals eaten ${state.stats.eaten}`;
      WIN_LINES[3] = best > 0 ? bestLabel(best) : '';
      drawPanel('You survived the Long Night!', WIN_LINES, 'Press Space or click to play again', '#7ee787');
    } else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = `You fell on day ${state.day}, after ${state.nightsSurvived} night${state.nightsSurvived === 1 ? '' : 's'}.`;
      OVER_LINES[1] = `Wood gathered ${state.stats.wood}   •   Wolves slain ${state.stats.wolves}`;
      OVER_LINES[2] = `Things crafted ${state.stats.crafted}   •   Meals eaten ${state.stats.eaten}`;
      OVER_LINES[3] = best > 0 ? bestLabel(best) : '';
      drawPanel('The island wins this time', OVER_LINES, 'Press Space or click to try again', PALETTE.health);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}
