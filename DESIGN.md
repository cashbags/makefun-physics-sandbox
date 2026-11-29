# TIDALWRIGHT — design notes

## The setting

A tidal salvage yard, not a generic sandbox. The yard gives the physics
a reason to exist: a channel that must be crossed (the bridge contract),
a wreck that must be lifted (the crane), a tide that rises and falls on a
90-second cycle (the raft floats, the anchor sinks), and four storm fronts
that punish tall thin builds (the collapse contract). Every system in the
title is a system in the game: 6 parts, 5 materials, 8 contracts, 12
named contraptions, 4 storms.

## The engine (physics.js)

Verlet integration, written for this game, no vendored engine. Particles
carry position + previous position (velocity is implicit); distance
constraints hold parts together and snap past a strain limit. Units are
pixels and seconds; gravity is 900 px/s².

- **Beams** push and pull. **Ropes** only pull — they go slack under
  compression. **Pistons** breathe, their rest length oscillating with
  the yard clock. **Spokes** hold a wheel's rim to its hub.
- **Breakage** is the game: a link past its strain limit snaps, loudly,
  once. Pine is brittle (0.14), oak holds (0.22), steel cable is strong
  (0.34), rope is strongest in tension (0.65). A tower built as a stack
  of squares collapses; built as triangles, it stands.
- **Water** damps velocity before the move (the damped velocity is what
  the particle travels with, so water can never feed energy in) and
  applies buoyancy per material: pine 4.0, oak 3.0, steel 0.1, rope 2.0,
  canvas 3.5 — a pine raft floats ~25% submerged, a steel anchor sinks.
- **Wheels** roll on near-horizontal beams through a road snap: a rim
  particle within 16 px above the road (or 12 below) is set onto the
  beam's height at its x, less radius + 7, and its vertical speed is
  killed by the snap. Diagonals are walls, not roads. A wheel never
  rides its own links.

## What the tests caught

The headless world tests (`scripts/test-world.mjs`, 10/10) caught six
real bugs before the screenshots were taken:

1. **Water drag fed energy in.** The first version damped velocity after
   setting the previous position, so an underwater particle's speed was
   amplified ×1.86/step and everything rocketed upward. Damp before the
   move.
2. **Rope ends doubled a pin.** A rope end snapped to an existing pin
   while also placing a fresh particle at distance 0 made a degenerate
   link that exploded the solver. Ends reuse the snapped pin; links
   under 2 px rest are skipped.
3. **A beam's intermediate pins bent it into a zigzag.** They snapped to
   nearby deck pins, so a tower's diagonals zigzagged along the decks
   and the tower squashed flat. Only beam endpoints snap; intermediates
   are fresh particles.
4. **A truss diagonal with a midpoint pin sags into a V.** Each level
   sagged ~9 px; six levels is a flat pile. Tower (and bridge) diagonals
   and decks are single rigid links (`segs: 1`).
5. **A motor on the cart's body flips it.** The body outruns its wheels
   (they lose a little speed to ground friction, it does not), swings
   forward and down, and the cart ends up on its back with the wheels in
   the air. Only the wheels are motorised, on a wide wheelbase with a
   low body, and the wheels outweigh the body 4-to-1.
6. **The road snap bounced the wheels off the deck.** It preserved the
   wheel's vertical speed, so a wheel lifted clear of the road kept
   rising and the cart it carried hung below the deck and dragged. The
   snap now kills vertical speed and reaches 16 px above the road.

## Contracts and scoring (contracts.js)

Eight contracts, each with a win condition the engine checks and a
counted score: pay + speed + thrift + intact. Cross the Gap (cart
x > 780, y < 560) pays $240; Survive the Storm pays $300 if a build of
10+ parts stands through a full Gale unbroken. The score is counted from
the run, never invented — the result scene only raises its banner after
the cart really crossed.

## Determinism and staged scenes (rng.js, scenes.js)

The RNG is a seeded mulberry32; the yard, the wind and the tide are
functions of the seed. The four scenes (`?scene=cover|collapse|toolbar|
result&seed=tidalwright`) pre-build a contraption and run the sim on a
fixed 1/60 s clock, then freeze — so a screenshot is reproducible from
the game's own code, and two runs of `main.ts` produce byte-identical
output. `window.__shotReady` is set after staging + first frame.

## Rendering (render.js)

One canvas, 1280×720, drawn in layers: dusk sky, sun, clouds, the yard's
silhouette (warehouses, the beacon), the water with tide lines, then the
parts, then the HUD. The toolbar is a DOM overlay (224 px, left) so its
text stays crisp. The storm strip sits at x = 240 so it is never under
the toolbar. Sound is WebAudio-generated only, unlocked on first gesture;
there is no audio in headless captures.

## Files

```
game/index.html          the page
game/src/physics.js      verlet engine (particles, constraints, collision)
game/src/parts.js        part factory (beam, wheel, piston, balloon, rope, anchor)
game/src/materials.js    pine, oak, steel, rope, canvas
game/src/world.js        the yard, the tide, the four storm fronts
game/src/contracts.js    eight salvage contracts + scoring
game/src/contraptions.js twelve named presets
game/src/toolbar.js      part palette, materials, delete, rotate, save/load
game/src/input.js        mouse + keyboard
game/src/render.js       the yard at dusk
game/src/audio.js        WebAudio, generated only
game/src/scenes.js       the four staged shots
game/src/rng.js          seeded RNG
game/src/main.js         the game loop
```

Total game source ~105 KiB in 14 files — inside the 160 KiB dossier
text cap, and every line of it is this entry's own work.
