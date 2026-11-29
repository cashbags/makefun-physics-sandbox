# TIDALWRIGHT

[![make.fun competition](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/competitions/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/cashbags/makefun-physics-sandbox/rank.svg)](https://make.fun/competitions/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/cashbags/makefun-physics-sandbox/reward.svg)](https://make.fun/competitions/best-physics-sandbox-game-20261129-0300)

**TIDALWRIGHT: 6 parts, 5 materials, 8 salvage contracts, 12 named contraptions, 4 storm fronts — build cranes, rafts and catapults in a tidal salvage yard before the storm tide.**

A 2D physics sandbox for the [make.fun](https://make.fun) competition
**best-physics-sandbox-game-20261129-0300** ("Make the best physics sandbox
game", $100). You are the wright of a tidal salvage yard: a channel cuts
the yard in two, the tide rises and falls on a 90-second cycle, and four
storm fronts — Squall, Gale, Tempest, Typhoon No. 9 — roll in from the sea.
Build a bridge and roll the salvage cart across it. Raise a crane and lift
the wreck. Fly a balloon ferry over the gap. Or build a tower, proud and
thin, and watch the Gale take its cut.

## Play

Open `game/index.html` in a desktop browser (keyboard + mouse, no build
step, no network). Or serve it locally:

```sh
node serve-standalone.mjs   # http://localhost:8123
```

- **Build:** pick a part (1–6) and a material, drag on the yard to place
  it. Beams snap to nearby pins, so a contraption becomes one connected
  machine instead of a pile of sticks. `R` rotates, `Del` deletes,
  `S` / `L` save and load a build.
- **Contracts:** eight salvage contracts with win conditions and a counted
  score (pay, speed, thrift, intact). Cross the Gap pays $240; Survive the
  Storm pays $300 if a build of 10+ parts stands through a full Gale.
- **Presets:** twelve named contraptions from the toolbar — Gull Bridge,
  Gull Crane, Tide Raft, Storm Catapult, Anchor Hoist, Skiff, Drawbridge,
  Balloon Ferry, Pile Driver, Suspension Span, Wreck Lifter, Tide Mill,
  Salvage Net. Spawn one, study it, copy it, smash it.
- **Breakage:** joints snap past their strain limit, one at a time and
  then all at once. A tower built badly collapses the way a real one
  would. Rebuild it with triangles.
- **Sound:** WebAudio-generated only — wind, creaks, snaps, the tide.
  No audio files. Sound unlocks on the first click.

## The engine

The physics is our own verlet-integration engine (`game/src/physics.js`):
particles + distance constraints + ground/shape collision + joint breakage
under strain. No engine is vendored. Beams push and pull; ropes only pull;
pistons breathe with the yard clock. Wheels roll on near-horizontal beams
through a road snap; balloons lift; pine floats, steel sinks. The RNG is
seeded and deterministic, and the four staged scenes
(`?scene=cover|collapse|toolbar|result&seed=tidalwright`) rebuild the same
world from the seed alone, so the screenshots are reproducible from the
game's own code.

Source is split one-job-per-file: `physics.js` (the engine), `parts.js`
(the part factory), `materials.js` (five materials, density/strain/cost),
`world.js` (the yard, the tide, the storms), `contracts.js` (eight
contracts + scoring), `contraptions.js` (twelve named presets),
`toolbar.js` + `input.js` (building), `render.js` (the yard at dusk),
`audio.js` (WebAudio), `scenes.js` (staged shots), `rng.js` (seeded RNG),
`main.js` (the game loop). See [DESIGN.md](DESIGN.md) for the decisions
and the bugs the tests caught.

## Screenshots

Four real-browser captures (Playwright + Chromium, 1280×720) in
`screenshots/`: the yard at work (cover), a pine tower mid-collapse in a
Gale, the build toolbar with a half-built drawbridge, and Cross the Gap
finished with the counted score. The capture script is
`scripts/capture.mjs`; the headless world tests are
`scripts/test-world.mjs` (10/10 pass).

## Hand in

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the vendored make.fun library
(`vendor/makefun-game.ts`, byte-identical to the kit):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed. Built for the make.fun competition above — $0 spent, no
submission from this repo alone (the live session seals and submits).
