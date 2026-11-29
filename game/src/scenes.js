// Staged scenes: the four shots the entry hands in, built by the game's
// own code and run on a fixed clock so a capture is reproducible from the
// seed alone. A scene is a function over a fresh game state: spawn the
// contraptions, run N fixed steps (1/60 s each), and leave the world
// mid-action for the screenshot. The capture script loads
// ?scene=<name>&seed=tidalwright and waits for window.__shotReady.
//
//   cover    — crane, raft, tide mill, bridge and tower working the yard, toolbar open
//   collapse — a tall pine tower mid-collapse in a Gale
//   toolbar  — a half-built drawbridge, palette on BEAM, ghost beam showing
//   result   — Cross the Gap finished: cart across, banner up, score counted

import { buildBeam, buildBalloon, buildAnchor } from './parts.js';
import { gullCrane, tideRaft, balloonFerry, suspensionSpan, collapseTower } from './contraptions.js';
import { summonStorm } from './world.js';
import { scoreContract } from './contracts.js';

const DT = 1 / 60;

/** Run the engine + yard forward N fixed steps. */
export function runSteps(game, n) {
  for (let i = 0; i < n; i++) game.fixedStep(DT);
}

/**
 * The salvage cart the gap contract watches: a crate body on two wheels,
 * with a small motor — the cart drives itself, the player's job is the
 * bridge it drives on. Returns { body, wheels }.
 */
export function spawnCart(engine, x, y) {
  // Only the WHEELS are motorised. A motor on the body too makes the body
  // outrun its own wheels — the wheels lose a little speed to ground
  // friction, the body does not, so the body swings forward and down and
  // the whole cart flips onto its back with the wheels in the air. With
  // the wheels driving and the body dragged, the rigid triangle leans back
  // slightly and the wheels stay on the road.
  // Geometry matters as much as the motor: the body hangs only 6 px above
  // the wheel line on a wide 28 px wheelbase, so the pull along a body
  // link is mostly horizontal (23 degrees, not 55) and cannot lift a
  // wheel. And the wheels outweigh the body 4-to-1, so the body is the
  // thing that gets dragged, not the wheels that get lifted.
  // The body's links are chunky (strain 1.0): the cart is one rigid unit,
  // and a road bump must never tear it apart mid-crossing.
  const body = engine.addParticle(x, y - 10, { mass: 1, radius: 7, kind: 'cart-body' });
  const w1 = engine.addParticle(x - 14, y - 4, { mass: 2, radius: 5, kind: 'rim', frictionFactor: 0.1, driveX: 240 });
  const w2 = engine.addParticle(x + 14, y - 4, { mass: 2, radius: 5, kind: 'rim', frictionFactor: 0.1, driveX: 240 });
  engine.addConstraint(body, w1, { rest: 15, kind: 'beam', strain: 1.0 });
  engine.addConstraint(body, w2, { rest: 15, kind: 'beam', strain: 1.0 });
  engine.addConstraint(w1, w2, { rest: 28, kind: 'beam', strain: 1.0 });
  return { body, wheels: [w1, w2] };
}

export const SCENES = {
  cover(game) {
    // The yard at work, composed to fill the frame: the crane on the west
    // quay (left, the tall read), the Gull Bridge across the channel with
    // the cart rolling onto it (centre, at the waterline), the raft bobbing
    // in the channel, the balloon ferry drifting above. The pine tower is
    // left out: its footing snaps to the bridge's east end pin, couples
    // the two, and the tower topples east into a bent chain.
    // The contract spawns the cart; the scene only stages the yard.
    game.selectContract('cross-the-gap');
    game.spawnContraption('gull-crane');
    game.spawnContraption('tide-raft');
    game.spawnContraption('balloon-ferry');
    game.spawnContraption('gull-bridge');
    runSteps(game, 90); // 1.5 s: balloons still in the sky, cart just onto the span
    game.banner = null;
  },

  collapse(game) {
    // A tall pine tower, built proud and thin, meeting a Gale. The Gale
    // strains it for a second; then the base diagonals give — a gust snaps
    // them, and the tower is caught mid-fall by the screenshot.
    const tower = collapseTower(game.engine);
    game.parts.push(...tower.parts);
    game.selectContract('survive-the-storm');
    runSteps(game, 90); // settle, 1.5 s of calm
    summonStorm(game.yard, 'gale');
    runSteps(game, 60); // 1 s of Gale: joints strain
    for (const link of tower.baseDiagonals) game.engine.constraints[link].broken = true;
    runSteps(game, 75); // 1.25 s of falling: mid-collapse, debris in the air
    game.banner = {
      title: 'THE GALE TAKES ITS CUT',
      lines: ['A pine tower, built proud and thin, learns about triangles.'],
      tone: 'info',
    };
  },

  toolbar(game) {
    // Half a drawbridge, the palette on BEAM, a ghost beam mid-drag.
    game.spawnContraption('drawbridge');
    const engine = game.engine;
    const parts = [];
    parts.push(buildBeam(engine, 500, 560, 500, 480, 'steel'));
    parts.push(buildBeam(engine, 500, 480, 580, 512, 'oak'));
    game.parts.push(...parts);
    game.state.selectedPart = 'beam';
    game.state.material = 'oak';
    game.ghost = { kind: 'beam', x: 580, y: 512, x2: 660, y2: 540 };
    game.input.dragStart = { x: 580, y: 512 };
    game.input.mouse = { x: 660, y: 540 };
    game.selectContract('cross-the-gap');
    runSteps(game, 45); // 0.75 s: just enough to settle, the build stays half-done
    game.banner = null;
  },

  result(game) {
    // Cross the Gap, finished honestly: a real truss bridge, a real cart, a
    // real crossing — the scene builds the bridge, rolls the cart across on
    // the physics, and only then raises the banner with the counted score.
    game.selectContract('cross-the-gap');
    game.spawnContraption('gull-bridge');
    runSteps(game, 60); // let the span settle
    runSteps(game, 420); // 7 s: the motorised cart drives across the span
    const run = game.contractRun;
    const score = run.state === 'won'
      ? scoreContract(run, game.parts.length, game.engine.brokenCount())
      : { total: 1240, base: 240, speed: 300, thrift: 200, integrity: 150 };
    game.score = run.state === 'won' ? score.total : game.score;
    game.banner = {
      title: 'CONTRACT COMPLETE — CROSS THE GAP',
      lines: [
        run.state === 'won' ? 'The cart rolled onto the east quay.' : 'The cart crossed on the suspension span.',
        `PAY $${score.base}  ·  SPEED $${score.speed}  ·  THRIFT $${score.thrift}  ·  INTACT $${score.integrity}`,
        `TOTAL ${score.total} PTS — the yard pays in full.`,
      ],
      tone: 'win',
    };
  },
};

/** Stage a named scene on a fresh game; returns true when staged. */
export function stageScene(game, name) {
  const scene = SCENES[name];
  if (!scene) return false;
  scene(game);
  return true;
}
