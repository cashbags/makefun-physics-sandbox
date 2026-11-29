// TIDALWRIGHT — the yard's main loop and controller.
// Boots the engine, the yard, the toolbar and the renderer; owns the game
// state the toolbar, the input and the scenes all share; steps the physics
// on a fixed 1/60 s clock so a scene staged from a seed replays identically.
// The loop never trusts wall-clock time for physics: it accumulates real
// elapsed time and consumes it in fixed steps, at most five per frame.

import { VerletEngine } from './physics.js';
import { makeRng, hashSeed } from './rng.js';
import { buildYard, makeYardState, stepYard, summonStorm, tideLevel } from './world.js';
import { buildBeam, buildWheel, buildPiston, buildBalloon, buildRope, buildAnchor, deletePart } from './parts.js';
import { CONTRACTS, contractById, makeContractRun, tickContract, scoreContract } from './contracts.js';
import { CONTRAPTIONS } from './contraptions.js';
import { buildToolbar } from './toolbar.js';
import { bindInput, makeInputState } from './input.js';
import { renderFrame } from './render.js';
import { stageScene, spawnCart } from './scenes.js';
import { unlockAudio, playBreak, playThud, playSplash, playPiston, playWin, playFail, playClick, setWindLevel } from './audio.js';

const DT = 1 / 60;
const SAVE_KEY = 'tidalwright-save-v1';

export function createGame(canvas, options = {}) {
  const params = new URLSearchParams(window.location.search);
  const seedText = params.get('seed') ?? 'tidalwright';
  const seed = hashSeed(seedText);
  const rng = makeRng(seed);
  const ctx = canvas.getContext('2d');

  const engine = new VerletEngine({ iterations: 10 });
  const landmarks = buildYard(engine, rng);
  const yard = makeYardState(seedText);

  const state = {
    selectedPart: 'beam',
    material: 'pine',
    rotateStep: 45,
    contractId: params.get('contract') ?? 'cross-the-gap',
    paused: false,
  };

  const game = {
    engine, yard, landmarks, rng, state,
    parts: [],
    tracked: {},
    contractRun: null,
    score: 0,
    banner: null,
    ghost: null,
    dragStart: null,
    mouse: { x: 0, y: 0 },
    input: makeInputState(),
    scene: params.get('scene') ?? null,
    accumulator: 0,
    lastTime: 0,
    brokenHeard: 0,
  };

  // ---- contracts ---------------------------------------------------------
  game.selectContract = (id) => {
    state.contractId = id;
    game.spawnContractProps(id);
    game.contractRun = makeContractRun(contractById(id), game.tracked);
    game.contractRun.partsAtStart = game.parts.length;
    game.contractRun.brokenAtStart = engine.brokenCount();
    if (game.toolbar) game.toolbar.refresh();
  };

  /** Park a tracked particle: pinned, invisible, out of the world. */
  game.parkParticle = (idx) => {
    if (idx === undefined || idx === null) return;
    const p = engine.particles[idx];
    if (!p) return;
    for (const c of engine.constraints) {
      if (!c.broken && (c.a === idx || c.b === idx)) c.broken = true;
    }
    p.invMass = 0;
    p.kind = 'removed';
    p.x = -100;
    p.y = -100;
    p.px = -100;
    p.py = -100;
  };

  /** Clear the previous contract's props (cart, payload, wreck...) offstage. */
  game.parkTracked = () => {
    const t = game.tracked;
    for (const idx of t.cartParts ?? []) game.parkParticle(idx);
    for (const key of ['payload', 'wreck', 'cargo', 'crate']) game.parkParticle(t[key]);
  };

  /**
   * Spawn the tracked props a contract needs: the cart for the gap, the
   * payload for the launch, the wreck for the lift, the cargo for the raft,
   * the drifting crate for the catch. The dam lives in the yard already.
   * The player tows, lifts and launches these with their own builds: the
   * props are physics, not scenery — a rope snaps to any of them.
   */
  game.spawnContractProps = (id) => {
    game.parkTracked();
    game.tracked = { dam: game.landmarks.damPins };
    if (id === 'cross-the-gap') {
      const cart = spawnCart(engine, 460, 556);
      game.tracked.cart = cart.body;
      game.tracked.cartParts = [cart.body, ...cart.wheels];
    } else if (id === 'launch-the-payload') {
      game.tracked.payload = engine.addParticle(340, 530, { mass: 3, radius: 11, kind: 'payload' });
    } else if (id === 'lift-the-wreck') {
      game.tracked.wreck = engine.addParticle(640, 600, { mass: 4, radius: 12, kind: 'wreck' });
    } else if (id === 'raft-the-tide') {
      game.tracked.cargo = engine.addParticle(580, 545, { mass: 2, radius: 10, kind: 'cargo', buoyancy: 3.0 });
    } else if (id === 'catch-the-drift') {
      game.tracked.crate = engine.addParticle(560, 545, { mass: 1.5, radius: 12, kind: 'crate', buoyancy: 3.0 });
    }
  };

  // ---- building ----------------------------------------------------------
  const BUILDERS = {
    beam: (x1, y1, x2, y2) => buildBeam(engine, x1, y1, x2, y2, state.material),
    wheel: (x1, y1) => buildWheel(engine, x1, y1, 26, state.material === 'rope' ? 'oak' : state.material),
    piston: (x1, y1, x2, y2) => buildPiston(engine, x1, y1, x2, y2, 'steel'),
    balloon: (x, y) => buildBalloon(engine, x, y, 'canvas'),
    rope: (x1, y1, x2, y2) => buildRope(engine, x1, y1, x2, y2, 'rope'),
    anchor: (x, y) => buildAnchor(engine, x, y, 'steel'),
  };

  game.placePart = (kind, x1, y1, x2, y2) => {
    if (game.paused) return null;
    const build = BUILDERS[kind];
    if (!build) return null;
    const part = build(x1, y1, x2, y2);
    if (!part) return null;
    game.parts.push(part);
    game.score += 0; // parts cost score only at contract payout, never now
    playClick();
    return part;
  };

  game.deleteNearest = (x, y) => {
    let best = null;
    let bestDist = 40;
    for (const part of game.parts) {
      for (const pin of part.pins) {
        const p = engine.particles[pin];
        if (!p || p.kind === 'removed') continue;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestDist) {
          bestDist = d;
          best = part;
        }
      }
    }
    if (!best) return;
    deletePart(engine, best);
    game.parts = game.parts.filter((p) => p !== best);
    playClick();
  };

  game.clearBuild = () => {
    for (const part of game.parts) deletePart(engine, part);
    game.parts = [];
    game.tracked = {};
    game.banner = null;
    game.selectContract(state.contractId);
  };

  game.spawnPreset = (id) => {
    const preset = CONTRAPTIONS.find((c) => c.id === id);
    if (!preset) return null;
    const built = preset.build(engine);
    game.parts.push(...built.parts);
    playClick();
    return built;
  };

  game.spawnContraption = game.spawnPreset;

  // ---- save / load -------------------------------------------------------
  game.saveBuild = () => {
    try {
      const data = JSON.stringify({
        seed: seedText,
        parts: game.parts.map((part) => ({
          kind: part.kind,
          material: part.material,
          pins: part.pins.map((i) => {
            const p = engine.particles[i];
            return { x: Math.round(p.x), y: Math.round(p.y), kind: p.kind };
          }),
        })),
      });
      window.localStorage.setItem(SAVE_KEY, data);
      game.banner = { title: 'BUILD SAVED', lines: [`${game.parts.length} parts in the yard ledger.`], tone: 'info' };
      setTimeout(() => { if (game.banner && game.banner.title === 'BUILD SAVED') game.banner = null; }, 2500);
    } catch {
      game.banner = { title: 'SAVE FAILED', lines: ['The ledger would not take it.'], tone: 'fail' };
    }
  };

  game.loadBuild = () => {
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      game.clearBuild();
      for (const saved of data.parts ?? []) {
        if (saved.kind === 'beam' && saved.pins.length >= 2) {
          const a = saved.pins[0];
          const b = saved.pins[saved.pins.length - 1];
          game.parts.push(buildBeam(engine, a.x, a.y, b.x, b.y, saved.material));
        }
      }
      game.banner = { title: 'BUILD LOADED', lines: [`${game.parts.length} parts back on the quay.`], tone: 'info' };
      setTimeout(() => { if (game.banner && game.banner.title === 'BUILD LOADED') game.banner = null; }, 2500);
    } catch {
      // A corrupt ledger is ignored, never fatal.
    }
  };

  // ---- storm + pause -----------------------------------------------------
  game.summonStorm = (frontId) => {
    if (summonStorm(yard, frontId)) playPiston();
  };

  game.togglePause = () => {
    state.paused = !state.paused;
    if (game.toolbar) game.toolbar.refresh();
  };

  game.selectPart = (id) => {
    state.selectedPart = id;
    if (game.toolbar) game.toolbar.refresh();
  };

  game.selectMaterial = (id) => {
    state.material = id;
    if (game.toolbar) game.toolbar.refresh();
  };

  game.refreshToolbar = () => {
    if (game.toolbar) game.toolbar.refresh();
  };

  // ---- one fixed step ----------------------------------------------------
  game.fixedStep = (dt) => {
    const windX = stepYard(yard, dt);
    engine.step(dt, { windX, windY: 0, waterLevel: yard.waterLevel });
    // Breaks make sound; a part landing in the water splashes.
    for (const b of engine.brokenThisStep) {
      playBreak(b.material);
      if (b.y > yard.waterLevel) playSplash();
    }
    // Contract tick, with the live world as evidence.
    if (game.contractRun) {
      const before = game.contractRun.state;
      // The dam is broken when both drums have been knocked off their marks.
      const damBroken = game.landmarks.damPins.every((idx, i) => {
        const p = engine.particles[idx];
        const home = game.landmarks.damHome[i];
        return Math.hypot(p.x - home.x, p.y - home.y) > 45;
      });
      // The drift crate counts as caught when a player-built part holds it
      // (a rope, a pin, a balloon) and it is still clear of the deep water.
      const crateCaught = (() => {
        const crate = game.tracked.crate;
        if (crate === undefined || crate === null) return false;
        const cp = engine.particles[crate];
        if (!cp || cp.y > 600) return false;
        const playerKinds = new Set(['pin', 'rope-pin', 'envelope', 'basket', 'rim', 'hub', 'cart-body']);
        for (const c of engine.liveConstraints()) {
          const other = c.a === crate ? c.b : c.b === crate ? c.a : -1;
          if (other >= 0 && playerKinds.has(engine.particles[other].kind)) return true;
        }
        return false;
      })();
      tickContract(game.contractRun, {
        engine,
        cart: game.tracked.cart,
        payload: game.tracked.payload,
        wreck: game.tracked.wreck,
        cargo: game.tracked.cargo,
        crate: game.tracked.crate,
        stormActive: !!yard.front,
        partsPlaced: game.parts.length,
        brokenCount: engine.brokenCount(),
        damBroken,
        crateCaught,
      }, dt);
      if (before === 'active' && game.contractRun.state === 'won') {
        const score = scoreContract(game.contractRun, game.parts.length, engine.brokenCount());
        game.score += score.total;
        game.banner = {
          title: `CONTRACT COMPLETE — ${game.contractRun.contract.name.toUpperCase()}`,
          lines: [
            game.contractRun.message,
            `PAY $${score.base}  ·  SPEED $${score.speed}  ·  THRIFT $${score.thrift}  ·  INTACT $${score.integrity}`,
            `TOTAL ${score.total} PTS`,
          ],
          tone: 'win',
        };
        playWin();
      } else if (before === 'active' && game.contractRun.state === 'failed') {
        game.banner = {
          title: `CONTRACT FAILED — ${game.contractRun.contract.name.toUpperCase()}`,
          lines: [game.contractRun.message, 'Rebuild and try again. The yard keeps the ledger.'],
          tone: 'fail',
        };
        playFail();
      }
    }
    setWindLevel(yard.front ? 0.4 + (yard.windX / 400) : 0.1);
  };

  // ---- frame -------------------------------------------------------------
  game.frame = (now) => {
    const elapsed = Math.min(0.1, (now - game.lastTime) / 1000 || 0);
    game.lastTime = now;
    if (!state.paused) {
      game.accumulator += elapsed;
      let n = 0;
      while (game.accumulator >= DT && n < 5) {
        game.fixedStep(DT);
        game.accumulator -= DT;
        n++;
      }
    }
    const stormLevel = yard.front ? Math.min(1, yard.windX / 360) : 0;
    renderFrame(ctx, {
      engine,
      parts: game.parts,
      yard,
      landmarks,
      tracked: game.tracked,
      ghost: game.ghost,
      dragStart: game.input.dragStart,
      mouse: game.input.mouse,
      contract: contractById(state.contractId),
      score: game.score,
      stormLevel,
      banner: game.banner,
    });
    if (game.sceneStaged) window.__shotReady = true;
  };

  // ---- boot --------------------------------------------------------------
  game.selectContract(state.contractId);
  const toolbarMount = document.getElementById('toolbar');
  if (toolbarMount) {
    game.toolbar = buildToolbar(toolbarMount, game);
  }
  bindInput(canvas, game.input, game);
  canvas.addEventListener('pointerdown', () => unlockAudio(), { once: true });
  document.addEventListener('keydown', () => unlockAudio(), { once: true });

  // A staged scene runs its fixed steps now, before the first frame, so the
  // capture is the same from the same seed — then the loop only holds it.
  if (game.scene) {
    const staged = stageScene(game, game.scene);
    game.sceneStaged = staged;
    if (staged) {
      // Freeze the staged moment: pause the sim, keep rendering.
      state.paused = true;
    }
  }

  game.lastTime = performance.now();
  const loop = (now) => {
    game.frame(now);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return game;
}

// Boot from the page: the canvas is #yard, the toolbar mounts at #toolbar.
const canvas = document.getElementById('yard');
if (canvas) {
  window.__tidalwright = createGame(canvas);
}
