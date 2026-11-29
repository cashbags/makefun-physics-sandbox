// The yard's twelve named contraptions: preset builds a player can spawn
// from the toolbar, study, copy, or smash. Each one is a small function over
// the part factory, placed where it belongs in the yard — a crane on the
// west quay, a raft in the channel, a catapult behind the dam wall. Spawning
// one costs nothing; learning from it is the point.

import { buildBeam, buildWheel, buildPiston, buildBalloon, buildRope, buildAnchor } from './parts.js';

/** A flat truss bridge across the channel: triangles, not squares. The deck
 *  slopes gently from the west quay (555) to the east quay (543) so its end
 *  pins rest exactly on the quays instead of straining against them. */
export function gullBridge(engine) {
  const parts = [];
  const deckY = (x) => 555 - ((x - 500) * 12) / 260;
  for (let x = 500; x < 760; x += 52) {
    const y1 = deckY(x);
    const y2 = deckY(x + 52);
    parts.push(buildBeam(engine, x, y1, x + 52, y2, 'oak'));
    const ax = x + 26;
    const ay = (y1 + y2) / 2 - 26;
    parts.push(buildBeam(engine, x, y1, ax, ay, 'pine'));
    parts.push(buildBeam(engine, x + 52, y2, ax, ay, 'pine'));
  }
  return { name: 'Gull Bridge', parts };
}

/** A dockside crane: a mast, a jib, a counterweight and a hook on a rope. */
export function gullCrane(engine) {
  const parts = [];
  parts.push(buildBeam(engine, 320, 560, 320, 380, 'oak'));
  parts.push(buildBeam(engine, 320, 380, 500, 420, 'oak'));
  parts.push(buildBeam(engine, 320, 380, 230, 430, 'pine'));
  parts.push(buildBeam(engine, 320, 430, 500, 420, 'pine'));
  parts.push(buildBeam(engine, 320, 430, 320, 560, 'pine'));
  parts.push(buildAnchor(engine, 260, 556, 'steel'));
  // The hook carries a salvage crate, not a wheel: a single light particle
  // the rope can hold without jerking, and the yard's business in one image.
  engine.addParticle(500, 492, { mass: 1.5, radius: 10, kind: 'crate' });
  parts.push(buildRope(engine, 500, 420, 500, 480, 'rope'));
  return { name: 'Gull Crane', parts };
}

/** A raft of pine with a canvas sail, floating in the channel. */
export function tideRaft(engine) {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    parts.push(buildBeam(engine, 580 + i * 30, 540, 580 + i * 30, 590, 'pine'));
  }
  parts.push(buildBeam(engine, 575, 545, 685, 545, 'pine'));
  parts.push(buildBeam(engine, 575, 585, 685, 585, 'pine'));
  parts.push(buildBeam(engine, 630, 545, 630, 480, 'pine'));
  parts.push(buildBeam(engine, 630, 480, 672, 540, 'canvas'));
  parts.push(buildBeam(engine, 630, 480, 588, 540, 'canvas'));
  return { name: 'Tide Raft', parts };
}

/** A piston catapult: a throwing arm, a pivot, a piston cocked to fire. */
export function stormCatapult(engine) {
  const parts = [];
  parts.push(buildBeam(engine, 300, 560, 300, 480, 'oak'));
  parts.push(buildBeam(engine, 300, 480, 420, 480, 'oak'));
  parts.push(buildBeam(engine, 420, 480, 420, 560, 'oak'));
  parts.push(buildBeam(engine, 300, 480, 360, 400, 'pine'));
  parts.push(buildPiston(engine, 320, 556, 360, 400, 'steel'));
  parts.push(buildWheel(engine, 440, 470, 16, 'oak'));
  return { name: 'Storm Catapult', parts };
}

/** A hoist: an A-frame over the channel edge with a rope down to the anchor. */
export function anchorHoist(engine) {
  const parts = [];
  parts.push(buildBeam(engine, 760, 548, 800, 440, 'oak'));
  parts.push(buildBeam(engine, 840, 548, 800, 440, 'oak'));
  parts.push(buildBeam(engine, 760, 548, 840, 548, 'pine'));
  parts.push(buildBeam(engine, 780, 490, 820, 490, 'pine'));
  parts.push(buildBalloon(engine, 800, 420, 'canvas'));
  parts.push(buildRope(engine, 800, 440, 800, 500, 'rope'));
  return { name: 'Anchor Hoist', parts };
}

/** A two-wheeled skiff with a mast: it rolls, then it floats. */
export function skiff(engine) {
  const parts = [];
  parts.push(buildBeam(engine, 280, 520, 390, 520, 'pine'));
  parts.push(buildBeam(engine, 280, 520, 300, 552, 'pine'));
  parts.push(buildBeam(engine, 390, 520, 370, 552, 'pine'));
  parts.push(buildBeam(engine, 300, 552, 370, 552, 'pine'));
  parts.push(buildWheel(engine, 315, 540, 16, 'oak'));
  parts.push(buildWheel(engine, 360, 540, 16, 'oak'));
  parts.push(buildBeam(engine, 335, 520, 335, 440, 'pine'));
  parts.push(buildBalloon(engine, 335, 420, 'canvas'));
  return { name: 'Skiff', parts };
}

/** A drawbridge: a hinged span that a piston raises and lowers. */
export function drawbridge(engine) {
  const parts = [];
  parts.push(buildBeam(engine, 500, 560, 500, 480, 'steel'));
  parts.push(buildBeam(engine, 500, 480, 640, 540, 'oak'));
  parts.push(buildBeam(engine, 500, 480, 640, 540, 'pine'));
  parts.push(buildPiston(engine, 500, 480, 560, 520, 'steel'));
  parts.push(buildRope(engine, 500, 480, 640, 540, 'rope'));
  return { name: 'Drawbridge', parts };
}

/** A balloon ferry: two balloons, a slung platform, a cargo crate. */
export function balloonFerry(engine) {
  const parts = [];
  parts.push(buildBalloon(engine, 600, 380, 'canvas'));
  parts.push(buildBalloon(engine, 680, 380, 'canvas'));
  parts.push(buildBeam(engine, 600, 420, 680, 420, 'pine'));
  parts.push(buildBeam(engine, 600, 420, 640, 460, 'pine'));
  parts.push(buildBeam(engine, 680, 420, 640, 460, 'pine'));
  parts.push(buildBeam(engine, 620, 460, 660, 460, 'oak'));
  return { name: 'Balloon Ferry', parts };
}

/** A pile driver: a tall frame with a heavy weight on a rope, ready to drop. */
export function pileDriver(engine) {
  const parts = [];
  parts.push(buildBeam(engine, 840, 548, 840, 400, 'oak'));
  parts.push(buildBeam(engine, 920, 548, 920, 400, 'oak'));
  parts.push(buildBeam(engine, 840, 400, 920, 400, 'oak'));
  parts.push(buildBeam(engine, 840, 460, 920, 460, 'pine'));
  parts.push(buildAnchor(engine, 880, 430, 'steel'));
  parts.push(buildRope(engine, 880, 400, 880, 430, 'rope'));
  return { name: 'Pile Driver', parts };
}

/** A suspension span: two masts, a catenary rope, a deck hung beneath. */
export function suspensionSpan(engine) {
  const parts = [];
  parts.push(buildBeam(engine, 520, 560, 520, 440, 'steel'));
  parts.push(buildBeam(engine, 760, 548, 760, 440, 'steel'));
  parts.push(buildRope(engine, 520, 440, 640, 500, 'rope'));
  parts.push(buildRope(engine, 640, 500, 760, 440, 'rope'));
  for (let x = 540; x <= 740; x += 40) {
    parts.push(buildBeam(engine, x, 540, x + 40, 540, 'pine'));
    parts.push(buildRope(engine, x + 20, 500, x + 20, 540, 'rope'));
  }
  return { name: 'Suspension Span', parts };
}

/** A wreck lifter: sheer-legs on the east quay with balloons on every leg. */
export function wreckLifter(engine) {
  const parts = [];
  parts.push(buildBeam(engine, 900, 548, 940, 440, 'oak'));
  parts.push(buildBeam(engine, 980, 548, 940, 440, 'oak'));
  parts.push(buildBeam(engine, 900, 548, 980, 548, 'pine'));
  parts.push(buildBeam(engine, 920, 490, 960, 490, 'pine'));
  parts.push(buildBalloon(engine, 920, 420, 'canvas'));
  parts.push(buildBalloon(engine, 960, 420, 'canvas'));
  parts.push(buildRope(engine, 940, 440, 940, 520, 'rope'));
  parts.push(buildAnchor(engine, 940, 540, 'steel'));
  return { name: 'Wreck Lifter', parts };
}

/** A tide mill: a wheel in the channel current, turning on the tide. */
export function tideMill(engine) {
  const parts = [];
  parts.push(buildBeam(engine, 600, 640, 600, 480, 'oak'));
  parts.push(buildBeam(engine, 720, 640, 720, 480, 'oak'));
  parts.push(buildBeam(engine, 600, 480, 720, 480, 'oak'));
  parts.push(buildWheel(engine, 660, 560, 42, 'oak'));
  parts.push(buildBeam(engine, 660, 480, 660, 520, 'pine'));
  return { name: 'Tide Mill', parts };
}

/** The collapse tower: a tall pine truss on an oak footing, built proud and
 *  thin on purpose — narrow enough that a Gale takes it, on the east quay
 *  where the ground is actually under it. (A tower built over the channel
 *  falls in before the storm arrives: the yard's ground is the quays and
 *  the bed, and a base in mid-air is no base at all.) Returns the tower,
 *  the base diagonals to cut when the storm lands, and the top pins. */
export function collapseTower(engine) {
  const parts = [];
  parts.push(buildBeam(engine, 750, 543, 870, 543, 'oak', { segs: 1 })); // footing, east quay
  let baseDiagonals = [];
  let topBeam = null;
  for (let level = 0; level <= 6; level++) {
    const y0 = 543 - level * 34;
    // Every tower beam is a single rigid link (segs 1): a midpoint pin
    // would sag into a V and the six levels would squash flat.
    const deck = buildBeam(engine, 770, y0, 850, y0, level === 6 ? 'oak' : 'pine', { segs: 1 });
    parts.push(deck);
    if (level === 6) topBeam = deck;
    if (level > 0) {
      const d1 = buildBeam(engine, 770, y0 + 34, 850, y0, 'pine', { segs: 1 });
      const d2 = buildBeam(engine, 850, y0 + 34, 770, y0, 'pine', { segs: 1 });
      parts.push(d1, d2);
      if (level === 1) baseDiagonals = [...d1.links, ...d2.links];
    }
  }
  parts.push(buildBalloon(engine, 810, 300, 'canvas'));
  return { name: 'Collapse Tower', parts, baseDiagonals, topPins: [...(topBeam ? topBeam.pins : [])] };
}

/** A salvage net: a rope net strung low over the water, waiting for drift.
 *  Its posts stand on the channel bed, not in mid-air over it. */
export function salvageNet(engine) {
  const parts = [];
  parts.push(buildBeam(engine, 560, 640, 560, 460, 'pine'));
  parts.push(buildBeam(engine, 740, 640, 740, 460, 'pine'));
  for (let x = 560; x < 740; x += 30) {
    parts.push(buildRope(engine, x, 520, x + 30, 520, 'rope'));
  }
  parts.push(buildRope(engine, 560, 460, 740, 460, 'rope'));
  parts.push(buildRope(engine, 560, 520, 740, 520, 'rope'));
  return { name: 'Salvage Net', parts };
}

/** All twelve, in toolbar order. */
export const CONTRAPTIONS = [
  { id: 'gull-bridge', name: 'Gull Bridge', build: gullBridge },
  { id: 'gull-crane', name: 'Gull Crane', build: gullCrane },
  { id: 'tide-raft', name: 'Tide Raft', build: tideRaft },
  { id: 'storm-catapult', name: 'Storm Catapult', build: stormCatapult },
  { id: 'anchor-hoist', name: 'Anchor Hoist', build: anchorHoist },
  { id: 'skiff', name: 'Skiff', build: skiff },
  { id: 'drawbridge', name: 'Drawbridge', build: drawbridge },
  { id: 'balloon-ferry', name: 'Balloon Ferry', build: balloonFerry },
  { id: 'pile-driver', name: 'Pile Driver', build: pileDriver },
  { id: 'suspension-span', name: 'Suspension Span', build: suspensionSpan },
  { id: 'wreck-lifter', name: 'Wreck Lifter', build: wreckLifter },
  { id: 'tide-mill', name: 'Tide Mill', build: tideMill },
  { id: 'salvage-net', name: 'Salvage Net', build: salvageNet },
];
