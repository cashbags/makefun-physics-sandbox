// The yard itself: the ground the player builds on, the water that splits
// it, the tide that rises through the day, and the four storm fronts that
// roll in off the sea. The world is deterministic: same seed, same quay,
// same wreck, same tide table. Only the player's builds change.

import { makeRng } from './rng.js';

export const YARD_W = 1280;
export const YARD_H = 720;
export const WATER_BASE = 560; // waterline at slack tide
export const CHANNEL = { x1: 520, x2: 760 }; // the gap the contracts bridge

/** The four storm fronts, weakest to strongest. A front is wind + a name. */
export const STORM_FRONTS = [
  { id: 'squall', name: 'Squall', wind: 60, gusts: 40, seconds: 8, color: '#7d8a96' },
  { id: 'gale', name: 'Gale', wind: 140, gusts: 90, seconds: 12, color: '#6d7c8a' },
  { id: 'tempest', name: 'Tempest', wind: 240, gusts: 160, seconds: 16, color: '#57626e' },
  { id: 'typhoon', name: 'Typhoon No. 9', wind: 360, gusts: 240, seconds: 20, color: '#454f5a' },
];

/**
 * Build the yard's ground into the engine: the west quay, the east quay,
 * the channel bed, the wreck mound, the beacon hill and the dam wall.
 * Returns the named landmarks the contracts measure against.
 */
export function buildYard(engine, rng) {
  const ground = [
    // West quay: flat working ground where the player starts.
    [0, 560, 520, 560],
    // Channel bed, deep under the water.
    [520, 640, 760, 640],
    // East quay, slightly higher, where the far contracts sit.
    [760, 548, 1280, 548],
    // The wreck mound on the east quay: a slope to lift things over.
    [980, 548, 1060, 496],
    [1060, 496, 1140, 548],
    // Beacon hill, far east: the tower contract's target.
    [1180, 548, 1230, 500],
    [1230, 500, 1280, 500],
  ];
  for (const [x1, y1, x2, y2] of ground) engine.addGround(x1, y1, x2, y2);
  // The dam wall: two iron drums stacked on the east quay at x = 880. They
  // are real particles, not scenery: a dropped weight can knock them over,
  // and that is how the break-the-dam contract is won.
  const damLow = engine.addParticle(880, 534, { mass: 8, radius: 14, kind: 'dam' });
  const damHigh = engine.addParticle(880, 506, { mass: 8, radius: 12, kind: 'dam' });

  // Seeded scatter: mooring bollards, crates and scrap the eye can rest on.
  // West scatter stays east of the toolbar dock (x >= 260).
  const scatter = [];
  for (let i = 0; i < 14; i++) {
    scatter.push({
      x: rng.range(260, 480),
      y: 560,
      kind: rng.pick(['bollard', 'crate', 'barrel']),
      size: rng.range(8, 18),
    });
  }
  for (let i = 0; i < 8; i++) {
    scatter.push({
      x: rng.range(800, 1240),
      y: 548,
      kind: rng.pick(['bollard', 'crate', 'barrel']),
      size: rng.range(8, 18),
    });
  }

  return {
    westQuayY: 560,
    eastQuayY: 548,
    channelBedY: 640,
    beaconTop: { x: 1255, y: 500 },
    dam: { x: 880, y: 470 },
    damPins: [damLow, damHigh],
    damHome: [{ x: 880, y: 534 }, { x: 880, y: 506 }],
    wallX: 880,
    scatter,
  };
}

/**
 * The tide: a slow sine between slack water and high water. The yard clock
 * runs in seconds; high tide arrives every 90 seconds and lifts the
 * waterline 26 px, enough to float a raft that was beached.
 */
export function tideLevel(clockSeconds) {
  const phase = (clockSeconds / 90) * Math.PI * 2;
  return WATER_BASE - 13 + Math.sin(phase) * 13;
}

/** A storm front's wind at a moment inside it: base wind plus gusts. */
export function stormWind(front, secondsIn, rngStream) {
  const gust = Math.sin(secondsIn * 2.1 + rngStream) * 0.5 + Math.sin(secondsIn * 5.7) * 0.5;
  return front.wind + gust * front.gusts;
}

/** A yard state: clock, tide, wind, active front. Pure data, easy to test. */
export function makeYardState(seed = 'tidalwright') {
  const rng = makeRng(seed);
  return {
    rng,
    clock: 0,
    windX: 0,
    windY: 0,
    waterLevel: WATER_BASE,
    front: null, // active STORM_FRONTS entry or null
    frontSeconds: 0,
    frontSeed: rng.range(0, 100),
    stormHistory: [], // names of fronts that have rolled through
  };
}

/** Advance the yard clock one fixed step; returns the wind to apply. */
export function stepYard(state, dt) {
  state.clock += dt;
  state.waterLevel = tideLevel(state.clock);
  if (state.front) {
    state.frontSeconds += dt;
    state.windX = stormWind(state.front, state.frontSeconds, state.frontSeed);
    if (state.frontSeconds >= state.front.seconds) {
      state.stormHistory.push(state.front.name);
      state.front = null;
      state.frontSeconds = 0;
      state.windX = 0;
    }
  } else {
    // A harbour breeze, always there, never still.
    state.windX = 12 + Math.sin(state.clock * 0.4) * 8;
  }
  return state.windX;
}

/** Call a storm front in. Returns false if one is already rolling. */
export function summonStorm(state, frontId) {
  if (state.front) return false;
  const front = STORM_FRONTS.find((f) => f.id === frontId) ?? STORM_FRONTS[1];
  state.front = front;
  state.frontSeconds = 0;
  state.frontSeed = state.rng.range(0, 100);
  return true;
}
