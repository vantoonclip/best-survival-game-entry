# EMBERFALL — Build Notes v3

Rebuild from scratch, written fresh in a session that started after the
competition opened (1 Dec 2026 05:00 WIB / 30 Nov 2026 22:00 UTC). No source
file from any earlier version was opened or copied: every line below was
typed new from the design brief. Only the kit's `vendor/makefun-game.ts`
was copied byte-identical (sha256
`dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129`).

## The game

You are stranded on a small island. Survive **3 nights**: gather by day,
build at dusk, stay in the campfire's light at night, and don't let the
wolves — or your hunger — finish you.

- **Gather:** click a tree → wood, a rock → stone, a bush → berries.
  Bushes regrow after 40 s. Each tree/rock takes 3 axe hits, +2 per hit.
- **Build (keys 1–4, near the player):** `1` campfire (5 wood + 3 stone,
  90 s fuel), `2` thorn trap (4 wood, 30 damage, 2 uses), `3` cook raw meat
  near a lit fire, `4` bandage (2 berries, heals 35 with `Q`).
- **Eat (`E`):** berry (+16 hunger), then cooked meat (+42), then raw meat
  (+10, −3 hp). Hunger drains all the time, faster at night (0.62/s vs
  0.32/s by day); at 0 hunger, health drains 2.5/s.
- **Night:** 2 + nights-survived wolves spawn at the island's edge and
  circle the firelight at ~215 px — they never step into the light. A bold
  wolf sometimes darts in to ~95 px of the fire, close enough for the axe
  (30 damage; a wolf has 60 hp, drops 2 raw meat). With no lit fire they
  close in and bite for 12 damage. They flee at dawn.
- **Fire:** burns 90 s; click it with wood on hand to add 30 s per wood.
  A dead fire leaves a cold stone ring — build a fresh one next dusk.
- **Cycle:** day 75 s → dusk 10 s → night 60 s → dawn 10 s (155 s). Win
  after the third night ends at dawn; lose at 0 hp.
- **Controls:** WASD/arrows move, click swings the axe (also harvests and
  refuels), `1–4` craft, `E` eat, `Q` use bandage, `P` pause, `M` mute,
  Space starts / plays again.
- **HUD:** health + hunger bars, day + sun/moon dial, three moon icons for
  the nights to survive, six-slot hotbar, craft hints, message line.
- **Sound:** all SFX synthesised in WebAudio (chop, stone, pickup, eat,
  craft, growl, hurt, wolf death, refuel, win/lose jingles, fire crackle).
  No audio files.

## Files

- `game/index.html` — canvas 1280×720, loads the eight scripts in order.
- `game/src/config.js` — every tuning number + the palette.
- `game/src/random.js` — mulberry32 seeded RNG; the island is deterministic
  per `?seed=` (default 20261201).
- `game/src/world.js` — state + rules only, no DOM: `newGame`, `tickGame`
  (fixed 1/60 s steps), harvest/craft/eat/wolves/fire, win/lose.
- `game/src/input.js` — keyboard + mouse, edge-triggered keys.
- `game/src/audio.js` — WebAudio synth SFX + fire crackle.
- `game/src/render.js` — sky/island/resources/wolves/player/fire,
  night darkness with firelight holes, HUD, title/pause/win/lose screens.
- `game/src/shots.js` — autopilot staging for `?shot=day|night|build|win`.
- `game/src/main.js` — boot, fixed-step loop, `?seed=` + `?shot=`,
  `window.EMBERFALL` test hooks (`game`, `step(seconds)`, `restart()`).
- `main.ts` — hand-in program (own structure): wipes `/output` (or
  `MAKEFUN_OUTPUT_DIR`), copies `game/` + `screenshots/`, writes
  `dossier.json` via the kit's `buildDossier`. Two runs → byte-identical.
- `LICENSE` — MIT, typed out. `.makefun/owner.json` — wallet claim file.
- `README.md` — title + 3 make.fun badges + description + "Run it".

## Verification (this build, 1 Dec 2026)

- **Node rule tests** (`/tmp/emberfall-test-rules.cjs`, headless, loads the
  game's own files in a VM): **23/23 pass** — determinism, harvest yields,
  craft costs/refusals, eat priority, night spawn + wolves outside the
  light + no bites while lit, dawn count + flee, fire fuel drain,
  starvation → lose, wolf probes within axe reach, and a scripted bot
  that gathers, builds at dusk, tends the fire and eats through all
  3 nights → win screen (day 3, hp 100, hunger 70).
- **Browser live test** (Playwright-cached Chromium headless, raw CDP):
  title renders, Space starts, WASD moves the player, click swings,
  30 s fast-forward advances the clock — **0 console errors** (an early
  favicon 404 was fixed with an inline `data:,` icon). All 4 screenshots
  re-rendered from the final code at 1280×800 JPEG, each under 256 KiB:
  `1-day.png` 82.1 KiB, `2-night.png` 71.0 KiB, `3-build.png` 83.0 KiB,
  `4-win.png` 60.1 KiB. Each was read back and checked visually.
- **`main.ts` determinism:** two runs to different directories, `diff -r`
  identical; dossier 468,835 bytes, total output 836 KiB.
- **Kit check** (kit fresh `/tmp/kit79/...`, level 79, no bundle):
  `competition_open` PASS, `snapshot` PASS (19 files),
  `license_osi` PASS, `entrypoint` PASS. `transcripts_present` FAILS —
  expected: bundling + submit are Marley's step, not the builder's.
  All transcript-gate checks skip without a bundle.

## Revisions made in this session (after the first play-test)

1. **Axe aim:** swings first hit the resource nearest the player, so a
   click on a bush next to a tree chopped the tree. Swings now hit the
   target nearest the *click point* (wolves and resources alike).
2. **Wolf steering:** the first circling code chased a point orbiting
   faster than the wolves could run, so they never closed in and never
   bit. Rewrote steering as radial + tangential components; wolves now
   settle on their orbit and, with no fire, close in to bite.
3. **Menu click bug:** a click on the play screen was eaten by the
   start-game check before it could reach the axe. Menu clicks now only
   start the game on menu screens.
4. **Wolf probes (gameplay):** the first bot run killed 0 wolves — with a
   lit fire, wolves stayed out of axe range forever, so raw meat and
   cooking were unreachable. Wolves now periodically dart to ~95 px of
   the fire, inside axe reach of a player standing by it.
5. **Hotbar labels:** "Daging mentah/mat ang" clipped at 92 px slots.
   Shortened to "Dg mentah / Dg matang", slots widened to 96 px.
6. **Favicon 404:** added an inline `data:,` icon; live test now reports
   0 console errors.

## What is left for Marley (do NOT do as builder)

Commit, bundle the transcripts of this session, kit check again with the
bundle, and submit before 10:00 WIB 1 Dec 2026 (round 1 closes 11:00 WIB;
hard deadline 2 Dec 05:00 WIB).
