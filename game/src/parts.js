// Part factory: every thing a player can place in the yard, built from the
// verlet engine's particles and constraints. A part is a small assembly —
// pins plus links — with a draw record the renderer reads. Parts snap to
// nearby free pins so a contraption becomes one connected machine instead of
// a pile of sticks.
//
// All coordinates are yard pixels. All builders are pure functions of the
// engine: they add particles and constraints and return a part record.

import { MATERIALS, MATERIAL_BUOYANCY, partCost } from './materials.js';

const SNAP_RADIUS = 14; // a new pin within this of a free pin joins it

/** Find a live particle near (x, y) that is free to join to, or -1. */
export function snapPin(engine, x, y) {
  let best = -1;
  let bestDist = SNAP_RADIUS;
  for (let i = 0; i < engine.particles.length; i++) {
    const p = engine.particles[i];
    if (p.invMass === 0 && p.kind === 'anchor') continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

/** Place (or snap to) a pin at (x, y) and return its index. */
export function pinAt(engine, x, y, options = {}) {
  const snapped = snapPin(engine, x, y);
  if (snapped >= 0) return snapped;
  return engine.addParticle(x, y, {
    mass: options.mass ?? 1, radius: 5, kind: 'pin',
    buoyancy: options.buoyancy ?? 0,
  });
}

/**
 * A beam between two points. Long beams get intermediate pins every ~48 px
 * so they bend and break in the middle like a real span, not a magic rod.
 */
export function buildBeam(engine, x1, y1, x2, y2, materialId = 'pine', options = {}) {
  const mat = MATERIALS[materialId] ?? MATERIALS.pine;
  const buoyancy = MATERIAL_BUOYANCY[materialId] ?? 0;
  const length = Math.hypot(x2 - x1, y2 - y1);
  // `segs: 1` is a single rigid link: no midpoint pin to sag into a V.
  // A truss diagonal or a tower deck built with a midpoint sags ~9 px per
  // level under its own load, and six levels of that is a flat pile —
  // the tower must be a rigid truss, not a chain of Vs.
  const segs = options.segs ?? Math.max(1, Math.round(length / 48));
  const pins = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    // Only the ENDS snap to existing pins (that is how beams join). An
    // intermediate pin that snaps to a nearby deck pin would bend the beam
    // into a zigzag along the deck and the truss would lose its shape —
    // a tower built that way squashes flat under its own weight.
    if (i === 0 || i === segs) {
      pins.push(pinAt(engine, px, py, { mass: mat.density, buoyancy }));
    } else {
      pins.push(engine.addParticle(px, py, { mass: mat.density, radius: 5, kind: 'pin', buoyancy }));
    }
  }
  const links = [];
  for (let i = 0; i < pins.length - 1; i++) {
    if (pins[i] === pins[i + 1]) continue; // both ends snapped to one pin
    const a = engine.particles[pins[i]];
    const b = engine.particles[pins[i + 1]];
    const rest = Math.hypot(b.x - a.x, b.y - a.y);
    if (rest < 2) continue; // a degenerate link would explode the solver
    links.push(engine.addConstraint(pins[i], pins[i + 1], {
      rest,
      kind: 'beam',
      strain: mat.strain,
      stiffness: mat.stiffness,
      material: materialId,
    }));
  }
  return {
    kind: 'beam', material: materialId, pins, links,
    cost: partCost('beam', materialId, length),
  };
}

/**
 * A wheel: a hub pin ringed by six rim pins on spokes, plus a rim ring.
 * It rolls on the ground and carries whatever is pinned to its hub.
 */
export function buildWheel(engine, cx, cy, radius = 26, materialId = 'oak') {
  const mat = MATERIALS[materialId] ?? MATERIALS.oak;
  const hub = pinAt(engine, cx, cy, { mass: mat.density * 2, radius: 7, buoyancy: 0.5 });
  engine.particles[hub].kind = 'hub';
  // The hub may have snapped to a nearby pin: the rim is centred on where
  // the hub really is, not where the click was, or the spokes go slack.
  const hp = engine.particles[hub];
  const ccx = hp.x;
  const ccy = hp.y;
  const rim = [];
  const links = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const idx = engine.addParticle(ccx + Math.cos(a) * radius, ccy + Math.sin(a) * radius, {
      mass: mat.density * 0.6, radius: 5, kind: 'rim',
      buoyancy: MATERIAL_BUOYANCY[materialId] ?? 0.5, frictionFactor: 0.15,
    });
    rim.push(idx);
    // Spoke rest from the real hub-to-rim distance: the hub may have snapped
    // to a nearby pin, and a nominal rest would strain the wheel at once.
    const hubP = engine.particles[hub];
    const rimP = engine.particles[idx];
    links.push(engine.addConstraint(hub, idx, {
      rest: Math.hypot(rimP.x - hubP.x, rimP.y - hubP.y), kind: 'spoke', strain: mat.strain * 1.4, material: materialId,
    }));
  }
  for (let i = 0; i < 6; i++) {
    const a = engine.particles[rim[i]];
    const b = engine.particles[rim[(i + 1) % 6]];
    links.push(engine.addConstraint(rim[i], rim[(i + 1) % 6], {
      rest: Math.hypot(b.x - a.x, b.y - a.y), kind: 'beam',
      strain: mat.strain, material: materialId,
    }));
  }
  return {
    kind: 'wheel', material: materialId, pins: [hub, ...rim], links,
    hub, rim, radius, cost: partCost('wheel', materialId, radius * 2),
  };
}

/**
 * A piston between two points: a link whose rest length breathes in and out
 * with the yard clock, pushing whatever it joins. Anchor one end to the
 * ground and it becomes a catapult arm; join two frames and it walks.
 */
export function buildPiston(engine, x1, y1, x2, y2, materialId = 'steel') {
  const mat = MATERIALS[materialId] ?? MATERIALS.steel;
  const a = pinAt(engine, x1, y1, { mass: mat.density, buoyancy: 0.1 });
  const b = pinAt(engine, x2, y2, { mass: mat.density, buoyancy: 0.1 });
  const pa = engine.particles[a];
  const pb = engine.particles[b];
  const rest = Math.hypot(pb.x - pa.x, pb.y - pa.y);
  if (rest < 2 || a === b) {
    // Both ends on one pin: a piston with no throw is no piston at all.
    return { kind: 'piston', material: materialId, pins: [], links: [], cost: 0 };
  }
  const link = engine.addConstraint(a, b, {
    rest, kind: 'piston', strain: mat.strain,
    pistonAmp: Math.min(26, rest * 0.3), pistonRate: 0.5, pistonPhase: 0,
    material: materialId,
  });
  return {
    kind: 'piston', material: materialId, pins: [a, b], links: [link],
    cost: partCost('piston', materialId, rest),
  };
}

/**
 * A balloon: one buoyant envelope pin tied by short cords to a basket pin.
 * The envelope lifts; the basket carries. Tie the basket to a load with a
 * rope and the whole thing flies — until the wind takes it.
 */
export function buildBalloon(engine, x, y, materialId = 'canvas') {
  const envelope = engine.addParticle(x, y - 34, {
    mass: 0.4, radius: 22, kind: 'envelope', lift: 4200, drag: 0.02, buoyancy: 0.6,
  });
  // The basket is the balloon's own pin, never snapped to the yard: a basket
  // merged with a tower pin would inherit impossible cord lengths.
  const basket = engine.addParticle(x, y + 6, { mass: 0.8, radius: 6, kind: 'basket', buoyancy: 0.5 });
  const links = [];
  for (const dx of [-12, 12]) {
    const cord = engine.addParticle(x + dx, y - 12, { mass: 0.2, radius: 3, kind: 'cord' });
    links.push(engine.addConstraint(envelope, cord, {
      rest: 24, kind: 'rope', strain: 0.4, material: 'rope',
    }));
    links.push(engine.addConstraint(cord, basket, {
      rest: 20, kind: 'rope', strain: 0.4, material: 'rope',
    }));
  }
  return {
    kind: 'balloon', material: materialId, pins: [envelope, basket], links,
    envelope, basket, cost: partCost('balloon', materialId, 60),
  };
}

/**
 * A rope between two points: a chain of short links that only pulls. It
 * goes slack under compression, so it is the yard's way of hanging things
 * rather than holding them up.
 */
export function buildRope(engine, x1, y1, x2, y2, materialId = 'rope') {
  const mat = MATERIALS[materialId] ?? MATERIALS.rope;
  const length = Math.hypot(x2 - x1, y2 - y1);
  const segs = Math.max(1, Math.round(length / 26));
  const pins = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    // An end near an existing pin JOINS that pin instead of doubling it:
    // a second particle at the same spot with a made-up rest length is what
    // used to explode the solver. Interior pins are always fresh.
    if (i === 0 || i === segs) {
      const snapped = snapPin(engine, px, py);
      if (snapped >= 0 && snapped !== pins[0]) {
        pins.push(snapped);
        continue;
      }
    }
    pins.push(engine.addParticle(px, py, {
      mass: mat.density * 0.4, radius: 3, kind: 'rope-pin',
      buoyancy: MATERIAL_BUOYANCY[materialId] ?? 0.5,
    }));
  }
  const links = [];
  for (let i = 0; i < pins.length - 1; i++) {
    if (pins[i] === pins[i + 1]) continue;
    const a = engine.particles[pins[i]];
    const b = engine.particles[pins[i + 1]];
    const rest = Math.hypot(b.x - a.x, b.y - a.y);
    if (rest < 2) continue;
    links.push(engine.addConstraint(pins[i], pins[i + 1], {
      rest,
      kind: 'rope', strain: mat.strain, stiffness: mat.stiffness, material: materialId,
    }));
  }
  return {
    kind: 'rope', material: materialId, pins, links,
    cost: partCost('rope', materialId, length),
  };
}

/**
 * An anchor: a heavy pin sunk where it drops, plus a short chain stub the
 * player can rope onto. It does not move — it holds the line.
 */
export function buildAnchor(engine, x, y, materialId = 'steel') {
  const mat = MATERIALS[materialId] ?? MATERIALS.steel;
  const idx = engine.addParticle(x, y, { mass: 14, radius: 10, kind: 'anchor' });
  const ring = engine.addParticle(x, y - 16, { mass: 0.5, radius: 4, kind: 'ring' });
  const link = engine.addConstraint(idx, ring, {
    rest: 16, kind: 'beam', strain: 0.5, material: materialId,
  });
  return {
    kind: 'anchor', material: materialId, pins: [idx, ring], links: [link],
    cost: partCost('anchor', materialId, 20),
  };
}

/** Remove a part: break its links and drop its pins that nothing else uses. */
export function deletePart(engine, part) {
  for (const link of part.links) {
    engine.constraints[link].broken = true;
  }
  const usedElsewhere = new Set();
  for (const c of engine.constraints) {
    if (c.broken) continue;
    usedElsewhere.add(c.a);
    usedElsewhere.add(c.b);
  }
  for (const pin of part.pins) {
    if (!usedElsewhere.has(pin)) {
      engine.particles[pin].invMass = 0; // park it: invisible, weightless, out of the way
      engine.particles[pin].kind = 'removed';
      engine.particles[pin].x = -100;
      engine.particles[pin].y = -100;
      engine.particles[pin].px = -100;
      engine.particles[pin].py = -100;
    }
  }
}
