/**
 * EMBERFALL — hand-in program for make.fun best-survival-game-20261130-2200.
 *
 * What it does, in order:
 *   1. Finds this repository (the folder holding this file) and the output
 *      folder: /output, or MAKEFUN_OUTPUT_DIR when that variable is set.
 *   2. Wipes the output folder and copies game/ and screenshots/ into it.
 *   3. Builds dossier.json from exactly what was copied, using the kit's
 *      buildDossier from vendor/makefun-game.ts, and writes it to /output.
 *
 * Runs on Node 22+ with the standard library only, no network, no installs.
 * Two runs over the same repository write byte-identical output.
 */

import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// Caps the sealed scorer enforces on a valid entry.
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error('main.ts: ' + message);
  process.exit(1);
}

// Copies out of the read-only repository keep their 0444/0555 modes, so a
// later run could not remove them again. Make an output entry (and everything
// inside it) writable before removing it.
function makeWritable(path: string): void {
  const stat = lstatSync(path);
  chmodSync(path, stat.isDirectory() ? 0o755 : 0o644);
  if (stat.isDirectory()) {
    for (const entry of readdirSync(path)) makeWritable(join(path, entry));
  }
}

function main(): void {
  const repoRoot = dirname(fileURLToPath(import.meta.url));
  const outDir = process.env.MAKEFUN_OUTPUT_DIR
    ? resolve(process.env.MAKEFUN_OUTPUT_DIR)
    : '/output';

  for (const name of ['game', 'screenshots']) {
    const src = join(repoRoot, name);
    if (!existsSync(src)) fail('missing ' + name + '/ in ' + repoRoot);
  }

  // A clean output folder every run: nothing stale can sneak into the entry.
  // The grader mounts the output folder itself (owned by root): the program
  // may not remove, rename, recreate or chmod that folder — clear only the
  // entries inside it, never the folder itself.
  mkdirSync(outDir, { recursive: true });
  for (const entry of readdirSync(outDir)) {
    const target = join(outDir, entry);
    makeWritable(target);
    rmSync(target, { recursive: true, force: true });
  }
  cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

  // The dossier is built from the copied output, so it always describes
  // exactly the files the grader will see.
  let dossier: Uint8Array;
  try {
    dossier = buildDossier(outDir, DOSSIER_CAPS);
  } catch (err) {
    fail('buildDossier failed: ' + (err as Error).message);
  }
  writeFileSync(join(outDir, 'dossier.json'), dossier);

  console.log('EMBERFALL hand-in complete: ' + outDir);
  console.log('  game/ + screenshots/ copied, dossier.json written (' + dossier.length + ' bytes)');
}

main();
