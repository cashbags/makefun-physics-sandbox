// TIDALWRIGHT physics: a small verlet-integration engine written for this game.
// Particles carry position + previous position (velocity is implicit); distance
// constraints hold parts together and snap when strained past their limit, so
// a tower that is built badly collapses the way a real one would: one joint
// at a time, then all at once. No engine is vendored; this file is the engine.
//
// Units: pixels, seconds. Gravity points down (+y). The yard is 1280 x 720.

export const GRAVITY = 900; // px/s^2, harbour gravity

/**
 * One point of matter. `invMass` 0 means pinned to the world (an anchor
 * point, a quay bolt). `buoyancy` lifts it in water; `lift` lifts it in air
 * (balloons). `radius` is its collision size against ground and circles.
 */
export function makeParticle(x, y, options = {}) {
  return {
    x, y,
    px: x, py: y, // previous position: velocity = position - previous
    invMass: options.fixed ? 0 : 1 / (options.mass ?? 1),
    radius: options.radius ?? 4,
    buoyancy: options.buoyancy ?? 0,
    lift: options.lift ?? 0,
    drag: options.drag ?? 0,
    // A motorised part drives itself (the salvage cart); wheels roll
    // (low ground friction). These ride on the particle, not the options.
    driveX: options.driveX ?? 0,
    driveY: options.driveY ?? 0,
    frictionFactor: options.frictionFactor ?? 1,
    kind: options.kind ?? 'pin',
    id: options.id ?? 0,
  };
}

/**
 * One distance link between two particles. Beams push and pull; ropes only
 * pull (they go slack under compression); pistons breathe, their rest length
 * oscillating with the yard clock. `strain` is the fractional stretch that
 * snaps the link: 0.12 for a brittle pine beam, 0.35 for a steel cable.
 */
export function makeConstraint(a, b, options = {}) {
  const rest = options.rest ?? 0;
  return {
    a, b,
    rest,
    baseRest: rest,
    kind: options.kind ?? 'beam', // beam | rope | piston | spoke
    strain: options.strain ?? 0.2,
    stiffness: options.stiffness ?? 1,
    broken: false,
    pistonAmp: options.pistonAmp ?? 0,
    pistonRate: options.pistonRate ?? 1,
    pistonPhase: options.pistonPhase ?? 0,
    material: options.material ?? 'pine',
  };
}

export class VerletEngine {
  constructor(options = {}) {
    this.particles = [];
    this.constraints = [];
    this.ground = []; // {x1,y1,x2,y2, friction}
    this.circles = []; // {x,y,r}
    this.iterations = options.iterations ?? 10;
    this.gravity = options.gravity ?? GRAVITY;
    this.brokenThisStep = []; // {x, y, kind, material} — drained by the caller
    this.time = 0;
  }

  addParticle(x, y, options) {
    const p = makeParticle(x, y, { ...options, id: this.particles.length });
    this.particles.push(p);
    return this.particles.length - 1;
  }

  addConstraint(a, b, options) {
    const c = makeConstraint(a, b, options);
    this.constraints.push(c);
    return this.constraints.length - 1;
  }

  addGround(x1, y1, x2, y2, friction = 0.35) {
    this.ground.push({ x1, y1, x2, y2, friction });
  }

  addCircle(x, y, r) {
    this.circles.push({ x, y, r });
  }

  /** How stretched a link is right now, as a fraction of its rest length. */
  constraintStrain(c) {
    const a = this.particles[c.a];
    const b = this.particles[c.b];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    return Math.abs(dist - c.rest) / c.rest;
  }

  /** One fixed step. `env` carries wind, water and the yard clock. */
  step(dt, env = {}) {
    const windX = env.windX ?? 0;
    const windY = env.windY ?? 0;
    const waterLevel = env.waterLevel ?? Infinity;
    this.time += dt;
    this.brokenThisStep.length = 0;
    const dt2 = dt * dt;

    // 1. Integrate: velocity from the previous position, forces as acceleration.
    // Water drag damps the velocity BEFORE the move: the damped velocity is
    // what the particle travels with, so the water can never feed energy in.
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      let vx = (p.x - p.px) * (1 - p.drag);
      let vy = (p.y - p.py) * (1 - p.drag);
      let ax = windX;
      let ay = this.gravity + windY;
      ax += p.driveX ?? 0; // a motorised part (the salvage cart) drives itself
      ay += p.driveY ?? 0;
      if (p.y > waterLevel) {
        // Under water: buoyancy fights gravity, drag eats speed.
        ay -= p.buoyancy * this.gravity;
        vx *= 0.86;
        vy *= 0.86;
      }
      ay -= p.lift; // balloons rise
      p.px = p.x;
      p.py = p.y;
      p.x += vx + ax * dt2;
      p.y += vy + ay * dt2;
    }

    // 2. Pistons breathe before the solve, so their push is honoured.
    for (const c of this.constraints) {
      if (c.broken || c.kind !== 'piston') continue;
      c.rest = c.baseRest + c.pistonAmp * Math.sin(this.time * c.pistonRate * Math.PI * 2 + c.pistonPhase);
    }

    // 3. Relax constraints several passes: Gauss-Seidel, mass-weighted.
    for (let iter = 0; iter < this.iterations; iter++) {
      for (const c of this.constraints) {
        if (c.broken) continue;
        const a = this.particles[c.a];
        const b = this.particles[c.b];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        if (c.kind === 'rope' && dist <= c.rest) continue; // slack rope: no push
        const diff = ((dist - c.rest) / dist) * c.stiffness;
        const wSum = a.invMass + b.invMass;
        if (wSum === 0) continue;
        dx *= diff;
        dy *= diff;
        a.x += dx * (a.invMass / wSum);
        a.y += dy * (a.invMass / wSum);
        b.x -= dx * (b.invMass / wSum);
        b.y -= dy * (b.invMass / wSum);
      }
    }

    // 4. Breakage: a link past its strain limit snaps, loudly, once.
    for (const c of this.constraints) {
      if (c.broken) continue;
      const strain = this.constraintStrain(c);
      if (strain > c.strain) {
        c.broken = true;
        const a = this.particles[c.a];
        const b = this.particles[c.b];
        this.brokenThisStep.push({
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          kind: c.kind,
          material: c.material,
          strain,
        });
      }
    }

    // 5. Collide particles with ground segments and circles.
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      for (const g of this.ground) {
        collideSegment(p, g);
      }
      for (const c of this.circles) {
        const dx = p.x - c.x;
        const dy = p.y - c.y;
        const dist = Math.hypot(dx, dy);
        const min = c.r + p.radius;
        if (dist < min && dist > 0.0001) {
          p.x = c.x + (dx / dist) * min;
          p.y = c.y + (dy / dist) * min;
        }
      }
      // Yard walls: keep everything inside the 1280x720 playfield.
      if (p.x < p.radius) p.x = p.radius;
      if (p.x > 1280 - p.radius) p.x = 1280 - p.radius;
      if (p.y > 720 - p.radius) p.y = 720 - p.radius;
    }

    // 6. Solid bodies knock each other: a dropped anchor can smash the dam
    // drums, a weight can shove a crate. Only the heavy kinds collide —
    // the light pins of a structure never push each other apart.
    const SOLID = new Set(['anchor', 'dam', 'wreck', 'payload', 'cargo', 'crate', 'cart-body']);
    const solids = [];
    for (let i = 0; i < this.particles.length; i++) {
      if (SOLID.has(this.particles[i].kind)) solids.push(i);
    }
    for (let a = 0; a < solids.length; a++) {
      for (let b = a + 1; b < solids.length; b++) {
        const pa = this.particles[solids[a]];
        const pb = this.particles[solids[b]];
        if (pa.kind === 'removed' || pb.kind === 'removed') continue;
        const dx = pb.x - pa.x;
        const dy = pb.y - pa.y;
        const dist = Math.hypot(dx, dy);
        const min = pa.radius + pb.radius;
        if (dist >= min || dist < 0.0001) continue;
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = min - dist;
        const wSum = pa.invMass + pb.invMass;
        if (wSum === 0) continue;
        pa.x -= nx * overlap * (pa.invMass / wSum);
        pa.y -= ny * overlap * (pa.invMass / wSum);
        pb.x += nx * overlap * (pb.invMass / wSum);
        pb.y += ny * overlap * (pb.invMass / wSum);
      }
    }

    // 7. Wheels roll on near-horizontal beams: the cart's road is the bridge
    // deck. A rim particle riding a deck-flat beam is snapped onto the road:
    // the beam's height at the wheel's x, less the wheel's radius. The snap
    // reaches a wheel up to 16 px above the road — a wheel lifted clear of
    // it by a bounce must be caught, not left floating — and a wheel that
    // fell off the deck stays off it. The wheel's vertical speed is killed
    // by the snap: a wheel that keeps its upward speed bounces off the road
    // and the cart it carries hangs below the deck and drags. The road sits
    // the wheel 7 px clear of the beam line (radius + 7), so a body hung
    // below the wheels clears the deck instead of clipping through it.
    // Diagonals (|dy| > 6) are walls, not roads, and a wheel never rides
    // its own links.
    for (let pi = 0; pi < this.particles.length; pi++) {
      const p = this.particles[pi];
      if (p.kind !== 'rim' || p.invMass === 0) continue;
      for (const c of this.constraints) {
        if (c.broken || c.kind !== 'beam') continue;
        if (c.a === pi || c.b === pi) continue;
        const a = this.particles[c.a];
        const b = this.particles[c.b];
        if (Math.abs(b.y - a.y) > 6) continue; // decks only, never diagonals
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const beamY = a.y + dy * t;
        const gap = p.y - beamY; // > 0: the wheel is below the road line
        if (gap > -16 && gap < 12) {
          p.y = beamY - (p.radius + 7);
          p.py = p.y; // road-bound: no vertical speed survives the snap
        }
      }
    }
  }

  /** Live links only, for rendering and scoring. */
  liveConstraints() {
    return this.constraints.filter((c) => !c.broken);
  }

  brokenCount() {
    let n = 0;
    for (const c of this.constraints) if (c.broken) n++;
    return n;
  }
}

/** Push a particle out of a ground segment, with friction on the slide. */
function collideSegment(p, g) {
  const dx = g.x2 - g.x1;
  const dy = g.y2 - g.y1;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((p.x - g.x1) * dx + (p.y - g.y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = g.x1 + dx * t;
  const cy = g.y1 + dy * t;
  const ox = p.x - cx;
  const oy = p.y - cy;
  const dist = Math.hypot(ox, oy);
  if (dist >= p.radius || dist === 0) return;
  const nx = ox / dist;
  const ny = oy / dist;
  p.x = cx + nx * p.radius;
  p.y = cy + ny * p.radius;
  // Friction: bleed the tangential slide. A particle's own friction factor
  // (wheels roll: ~0.15) scales the ground's grip.
  const vx = p.x - p.px;
  const vy = p.y - p.py;
  const vn = vx * nx + vy * ny;
  const tx = vx - vn * nx;
  const ty = vy - vn * ny;
  const f = g.friction * (p.frictionFactor ?? 1);
  p.px = p.x - tx * (1 - f) - vn * nx * 0.2;
  p.py = p.y - ty * (1 - f) - vn * ny * 0.2;
}
