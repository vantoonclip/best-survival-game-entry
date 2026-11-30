'use strict';
/* EMBERFALL — every tuning number lives here, so balance changes are one edit.
   Canvas is a fixed 1280x720 stage; the world is the island drawn on it. */

const CFG = {
  canvasW: 1280,
  canvasH: 720,

  // One full day cycle, in seconds: day 75, dusk 10, night 60, dawn 10.
  dayLength: 75,
  duskLength: 10,
  nightLength: 60,
  dawnLength: 10,
  nightsToWin: 3,

  // Island shape (an ellipse the player cannot leave).
  islandX: 640,
  islandY: 385,
  islandRX: 520,
  islandRY: 285,

  playerRadius: 20,
  playerSpeed: 175,
  swingRange: 86,
  swingCooldown: 0.45,

  // Resources.
  treeCount: 14,
  rockCount: 10,
  bushCount: 8,
  treeHits: 3,
  rockHits: 3,
  woodPerHit: 2,
  stonePerHit: 2,
  berryPerBush: 2,
  bushRegrowSeconds: 40,

  // Crafting costs.
  fireCost: { wood: 5, stone: 3 },
  trapCost: { wood: 4 },
  bandageCost: { berry: 2 },
  fireFuelSeconds: 90,
  refuelSeconds: 30,
  trapDamage: 30,
  trapUses: 2,
  trapRadius: 30,

  // Hunger and health.
  hungerMax: 100,
  hpMax: 100,
  hungerDrainDay: 0.32,
  hungerDrainDusk: 0.45,
  hungerDrainNight: 0.62,
  hungerDrainDawn: 0.45,
  starveHpPerSecond: 2.5,
  berryHunger: 16,
  cookedHunger: 42,
  rawHunger: 10,
  rawHpCost: 3,
  bandageHeal: 35,

  // Wolves.
  wolfHp: 60,
  wolfBiteDamage: 12,
  wolfBiteCooldown: 1.4,
  wolfSpeedCircle: 95,
  wolfSpeedChase: 135,
  wolfAxeDamage: 30,
  wolfCircleRadius: 215,
  wolfMeatDrop: 2,

  // Fire light.
  fireLightRadius: 195,
  playerLightRadius: 70,
};

// Cycle length derived from the four phases, so the phases can never drift apart.
CFG.cycleLength = CFG.dayLength + CFG.duskLength + CFG.nightLength + CFG.dawnLength;

// Palette: one place for every colour the renderer uses.
CFG.colors = {
  skyDayTop: '#7ec8f7',
  skyDayBottom: '#cfeefb',
  skyDuskTop: '#e8804f',
  skyDuskBottom: '#f7c873',
  skyNightTop: '#0a1030',
  skyNightBottom: '#1d2a55',
  skyDawnTop: '#f2a65a',
  skyDawnBottom: '#ffe3a3',
  sand: '#e8d29a',
  grass: '#79b657',
  grassDark: '#5d9c44',
  water: '#3f8fd2',
  waterDeep: '#2b6cb0',
  treeTrunk: '#7a5230',
  treeLeaf: '#3f8f3a',
  treeLeafLight: '#63b04e',
  rock: '#9aa0a8',
  rockDark: '#6e747c',
  berryBush: '#2f7d33',
  berry: '#e23b3b',
  playerSkin: '#f2c79b',
  playerHair: '#4a3220',
  playerShirt: '#2e7f86',
  playerPants: '#5b4636',
  wolfFur: '#8a8f99',
  wolfDark: '#5c616b',
  wolfEye: '#ff5340',
  fireCore: '#ffd23e',
  fireMid: '#ff8a2a',
  fireEdge: '#e23b1e',
  uiPanel: 'rgba(12, 20, 34, 0.72)',
  uiText: '#ffffff',
  uiAccent: '#ffd23e',
  hpGood: '#58d654',
  hpLow: '#ff5340',
  hungerBar: '#ffb13e',
};
