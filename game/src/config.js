// Emberfall — every tuning number and colour in one place.
// The world is 1920x1280; the camera shows a 1280x720 window that follows the player,
// so no rule below depends on the screen size.

export const WORLD = { width: 1920, height: 1280 };
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day: daylight, dusk, night, dawn — in seconds. Survive 3 nights to win. */
export const DAY = { day: 75, dusk: 10, night: 60, dawn: 10 };
export const NIGHTS_TO_WIN = 3;

export const PLAYER = {
  radius: 16,
  speed: 205,
  maxHealth: 100,
  maxHunger: 100,
  /** Hunger lost per second. */
  hungerDrain: 0.85,
  /** Health lost per second while starving. */
  starveDrain: 2,
  /** Axe reach in pixels, and swings per second at most. */
  reach: 78,
  swingCooldown: 0.35,
  invulnerable: 0.8,
};

export const WOLF = {
  radius: 15,
  speed: 172,
  health: 3,
  bite: 12,
  biteCooldown: 1.0,
  /** Wolves will not step inside a campfire's light. */
  fireKeepOut: 20,
};

export const TREE = { hits: 3, wood: 3, radius: 22 };
export const ROCK = { hits: 3, stone: 3, radius: 20 };
export const BUSH = { berries: 2, regrow: 40, radius: 18 };

export const COST = {
  campfire: { wood: 5, stone: 3 },
  spikes: { wood: 4 },
  bandage: { berries: 2 },
};
export const FIRE = { lightRadius: 265, fuelStart: 90, fuelMax: 120, fuelPerWood: 30 };
export const SPIKES = { radius: 26, damage: 2, hits: 4 };

export const FOOD = {
  berries: { hunger: 15, health: 0 },
  cooked: { hunger: 40, health: 10 },
  raw: { hunger: 10, health: -5 },
};

/** How many of each thing the island starts with (seeded scatter). */
export const SCATTER = { trees: 15, rocks: 11, bushes: 9, flowers: 40, pebbles: 30 };

export const PALETTE = {
  backdrop: '#0d1520',
  waterDeep: '#14425e',
  water: '#1d6a8a',
  waterShallow: '#2b8aa8',
  sand: '#e0c98f',
  sandDark: '#cbb273',
  grass: '#5da24a',
  grassDark: '#4c8a3d',
  grassLight: '#79bd63',
  treeTrunk: '#6b4a2f',
  treeLeaf: '#2f7a33',
  treeLeafLight: '#4da34d',
  rock: '#8d97a3',
  rockDark: '#6d7681',
  berryLeaf: '#3d8a3f',
  berry: '#e5484d',
  playerCloak: '#d97b2f',
  playerHood: '#b85c1e',
  playerSkin: '#f2c79b',
  wolf: '#3a3f4a',
  wolfDark: '#2b2f38',
  wolfEye: '#ffd23f',
  fireStone: '#7a7f87',
  fireLog: '#7a4a26',
  flameOuter: '#ff7a1a',
  flameInner: '#ffd23f',
  spike: '#8a6a3f',
  panel: '#1b2433',
  panelEdge: '#33415a',
  text: '#f2f0e6',
  muted: '#aab3c0',
  health: '#e5484d',
  hunger: '#f2a541',
  night: '#060a18',
  gold: '#ffd23f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'emberfall.best';
