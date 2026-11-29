// Headless world tests for TIDALWRIGHT (node, no browser, no DOM).
// Imports only the DOM-free modules — physics, parts, world, contracts,
// contraptions — and drives them through the same fixed steps the game
// uses. Every test prints PASS or FAIL with the measured number; the
// process exits non-zero when any test fails.
//
//   node scripts/test-world.mjs

import { VerletEngine } from '../game/src/physics.js';
import { makeRng } from '../game/src/rng.js';
import { buildYard, makeYardState, stepYard, summonStorm, tideLevel } from '../game/src/world.js';
import { buildBeam, buildBalloon, buildAnchor } from '../game/src/parts.js';
import { gullBridge, tideRaft, gullCrane, collapseTower } from '../game/src/contraptions.js';
import { makeContractRun, tickContract, contractById } from '../game/src/contracts.js';

const DT = 1 / 60;
let failures = 0;

function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} — ${detail}`);
  if (!ok) failures++;
}

function freshWorld() {
  const engine = new VerletEngine({ iterations: 10 });
  const rng = makeRng('tidalwright');
  const landmarks = buildYard(engine, rng);
  const yard = makeYardState('tidalwright');
  const step = (n) => {
    for (let i = 0; i < n; i++) {
      const windX = stepYard(yard, DT);
      engine.step(DT, { windX, windY: 0, waterLevel: yard.waterLevel });
    }
  };
  return { engine, landmarks, yard, step };
}

/** The salvage cart from the scenes: a crate body on two wheels, motorised. */
function spawnCart(engine, x, y) {
  // Only the WHEELS are motorised (see scenes.js): a motor on the body
  // makes it outrun its own wheels and flip the cart onto its back.
  // Wide wheelbase, low body, heavy wheels: the pull stays horizontal.
  const body = engine.addParticle(x, y - 10, { mass: 1, radius: 7, kind: 'cart-body' });
  const w1 = engine.addParticle(x - 14, y - 4, { mass: 2, radius: 5, kind: 'rim', frictionFactor: 0.1, driveX: 240 });
  const w2 = engine.addParticle(x + 14, y - 4, { mass: 2, radius: 5, kind: 'rim', frictionFactor: 0.1, driveX: 240 });
  engine.addConstraint(body, w1, { rest: 15, kind: 'beam', strain: 1.0 });
  engine.addConstraint(body, w2, { rest: 15, kind: 'beam', strain: 1.0 });
  engine.addConstraint(w1, w2, { rest: 28, kind: 'beam', strain: 1.0 });
  return body;
}

// 1. A truss bridge holds under its own weight for 10 s.
{
  const w = freshWorld();
  gullBridge(w.engine);
  w.step(600);
  const broken = w.engine.brokenCount();
  check('bridge-holds', broken <= 2, `broken=${broken} after 600 steps`);
}

// 2. A pine tower in a Gale, base diagonals cut, collapses visibly.
// The tower's own top pins are the measure — the balloon above it does
// not count, or its rise would read as the tower standing.
{
  const w = freshWorld();
  const tower = collapseTower(w.engine);
  const topY = () => Math.min(...tower.topPins.map((i) => w.engine.particles[i].y));
  w.step(90);
  const topBefore = topY();
  summonStorm(w.yard, 'gale');
  w.step(60);
  for (const link of tower.baseDiagonals) w.engine.constraints[link].broken = true;
  w.step(75);
  const topAfter = topY();
  const broken = w.engine.brokenCount();
  check('tower-collapses', broken >= 2 && topAfter > topBefore + 20, `broken=${broken} topY ${Math.round(topBefore)} -> ${Math.round(topAfter)}`);
}

// 3. A cart rolls across the truss bridge and reaches the east quay.
{
  const w = freshWorld();
  gullBridge(w.engine);
  const cart = spawnCart(w.engine, 460, 556);
  w.step(60);
  w.step(420);
  const end = w.engine.particles[cart];
  check('cart-crosses-gap', end.x > 780 && end.y < 560, `cart at (${Math.round(end.x)}, ${Math.round(end.y)}) after 480 steps`);
}

// 4. A balloon rises on its lift.
{
  const w = freshWorld();
  const b = buildBalloon(w.engine, 640, 400, 'canvas');
  const env0 = w.engine.particles[b.envelope].y;
  w.step(300);
  const env1 = w.engine.particles[b.envelope].y;
  check('balloon-rises', env1 < env0 - 50, `envelope y ${Math.round(env0)} -> ${Math.round(env1)}`);
}

// 5. The gap contract reports 'won' when the cart crosses.
{
  const w = freshWorld();
  gullBridge(w.engine);
  const cart = spawnCart(w.engine, 460, 556);
  const run = makeContractRun(contractById('cross-the-gap'), { cart });
  w.step(60);
  let state = 'active';
  for (let i = 0; i < 420 && state === 'active'; i++) {
    w.step(1);
    state = tickContract(run, {
      engine: w.engine, cart, stormActive: false, partsPlaced: 12,
      brokenCount: w.engine.brokenCount(),
    }, DT);
  }
  check('contract-cross-the-gap-wins', state === 'won', `state=${state} after ${Math.round(run.seconds * 10) / 10}s`);
}

// 6. A pine raft floats: its beam pins stay near the waterline, off the
// channel bed. (Only the beam pins count — the raft carries no anchor now.)
{
  const w = freshWorld();
  const raft = tideRaft(w.engine);
  w.step(300);
  const pins = raft.parts.flatMap((p) => p.pins).filter((i) => w.engine.particles[i].kind === 'pin');
  const ys = pins.map((i) => w.engine.particles[i].y);
  const lowest = Math.max(...ys);
  check('raft-floats', lowest < 620, `lowest raft pin y=${Math.round(lowest)} (bed 640, water ~${Math.round(w.yard.waterLevel)})`);
}

// 7. An anchor sinks and stays put.
{
  const w = freshWorld();
  const a = buildAnchor(w.engine, 640, 400, 'steel');
  w.step(300);
  const pin = w.engine.particles[a.pins[0]];
  check('anchor-sinks', pin.y > 600, `anchor y=${Math.round(pin.y)} after 300 steps`);
}

// 8. The tide table moves: high water differs from slack water. The tide
// runs a 90 s sine, so a quarter period (22.5 s) is the high-water mark.
{
  const low = tideLevel(0);
  const high = tideLevel(22.5);
  check('tide-moves', Math.abs(high - low) > 10, `tide(0s)=${Math.round(low)} tide(22.5s)=${Math.round(high)}`);
}

// 9. A crane stands: its mast stays upright for 10 s.
{
  const w = freshWorld();
  gullCrane(w.engine);
  w.step(600);
  const broken = w.engine.brokenCount();
  check('crane-stands', broken <= 2, `broken=${broken} after 600 steps`);
}

// 10. Determinism: the same seed, same steps, same bytes of state.
{
  const run = () => {
    const w = freshWorld();
    gullBridge(w.engine);
    const cart = spawnCart(w.engine, 460, 556);
    w.step(60);
    const body = w.engine.particles[cart];
    body.px = body.x - 6;
    w.step(240);
    return w.engine.particles.map((p) => `${Math.round(p.x * 100)},${Math.round(p.y * 100)}`).join('|');
  };
  const a = run();
  const b = run();
  check('deterministic-replay', a === b, `two runs ${a === b ? 'byte-identical' : 'DIVERGED'}`);
}

console.log(failures === 0 ? 'ALL TESTS PASSED' : `${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
