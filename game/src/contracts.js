// Salvage contracts: the goal mode. Each contract is a job the yard offers
// with a win condition the game can measure from the physics alone — no
// hand-waving, no "looks right": a cart either crosses the gap or it does
// not, a payload either clears the wall or it does not. Finish a contract
// and the yard pays: base pay, a speed bonus, a thrift bonus for using few
// parts, and an integrity bonus for bringing the build home unbroken.

export const CONTRACTS = [
  {
    id: 'cross-the-gap',
    name: 'Cross the Gap',
    pay: 240,
    blurb: 'Bridge the channel and roll the salvage cart to the east quay.',
    hint: 'Beams span, ropes hang. Anchor both ends or the bridge walks.',
  },
  {
    id: 'launch-the-payload',
    name: 'Launch the Payload',
    pay: 260,
    blurb: 'Hurl the payload crate over the dam wall, past x = 900.',
    hint: 'A piston is a catapult if you pin one end to the quay.',
  },
  {
    id: 'lift-the-wreck',
    name: 'Lift the Wreck',
    pay: 280,
    blurb: 'Raise the wreck anchor above y = 420 and hold it 3 seconds.',
    hint: 'Balloons lift, ropes carry. One balloon will not do it.',
  },
  {
    id: 'survive-the-storm',
    name: 'Survive the Storm',
    pay: 300,
    blurb: 'A build of 10+ parts stands through a full Gale, unbroken.',
    hint: 'Triangles, not squares. Steel at the joints, rope nowhere near.',
  },
  {
    id: 'raft-the-tide',
    name: 'Raft the Tide',
    pay: 260,
    blurb: 'Float a raft with its cargo across the channel on the tide.',
    hint: 'Canvas and pine float; steel sinks. Mind the waterline.',
  },
  {
    id: 'tower-to-the-beacon',
    name: 'Tower to the Beacon',
    pay: 320,
    blurb: 'Build a tower whose top pin reaches the beacon at y = 500.',
    hint: 'Build on the beacon hill, not the quay — every pixel counts.',
  },
  {
    id: 'break-the-dam',
    name: 'Break the Dam',
    pay: 280,
    blurb: 'Smash the dam wall: drop a weight on it until it gives way.',
    hint: 'Height is energy. A heavy anchor from a balloon is a hammer.',
  },
  {
    id: 'catch-the-drift',
    name: 'Catch the Drift',
    pay: 240,
    blurb: 'Catch the drifting crate with a net or balloon before it sinks.',
    hint: 'The crate drifts with the tide. A rope net under it works.',
  },
];

export function contractById(id) {
  return CONTRACTS.find((c) => c.id === id) ?? CONTRACTS[0];
}

/**
 * A contract run: tracks progress toward the win condition. The caller
 * feeds it the live world each tick; it reports 'active' | 'won' | 'failed'.
 * `tracked` holds the ids of the particles the contract watches (cart,
 * payload, wreck, cargo, dam, crate) so the checks read physics, not UI.
 */
export function makeContractRun(contract, tracked = {}) {
  return {
    contract,
    tracked,
    state: 'active',
    seconds: 0,
    holdSeconds: 0, // for holds like lift-the-wreck's 3 s
    stormSeen: false,
    partsAtStart: 0,
    brokenAtStart: 0,
    message: '',
  };
}

/** Score a finished contract: pay + speed + thrift + integrity. */
export function scoreContract(run, partsUsed, brokenCount) {
  const base = run.contract.pay;
  const speed = Math.max(0, 300 - Math.round(run.seconds * 4));
  const thrift = Math.max(0, 200 - partsUsed * 6);
  const integrity = Math.max(0, 150 - brokenCount * 25);
  return {
    base, speed, thrift, integrity,
    total: base + speed + thrift + integrity,
  };
}

/**
 * Evaluate one tick. `world` is the live game state the checks read:
 * { engine, cart, payload, wreck, cargo, raft, dam, crate, stormActive,
 *   partsPlaced, brokenCount }. Returns the run's state after the tick.
 */
export function tickContract(run, world, dt) {
  if (run.state !== 'active') return run.state;
  run.seconds += dt;
  const e = world.engine;
  const pos = (idx) => (idx === undefined || idx === null ? null : e.particles[idx]);

  switch (run.contract.id) {
    case 'cross-the-gap': {
      const cart = pos(world.cart);
      if (cart && cart.x > 780 && cart.y < 560) {
        run.state = 'won';
        run.message = 'The cart rolled onto the east quay.';
      }
      break;
    }
    case 'launch-the-payload': {
      const p = pos(world.payload);
      if (p && p.x > 900) {
        run.state = 'won';
        run.message = 'The payload cleared the dam wall.';
      } else if (p && p.y > 640 && p.x < 900) {
        run.state = 'failed';
        run.message = 'The payload sank in the channel.';
      }
      break;
    }
    case 'lift-the-wreck': {
      const w = pos(world.wreck);
      if (w && w.y < 420) {
        run.holdSeconds += dt;
        if (run.holdSeconds >= 3) {
          run.state = 'won';
          run.message = 'The wreck hangs clear of the water, held 3 s.';
        }
      } else {
        run.holdSeconds = 0;
      }
      break;
    }
    case 'survive-the-storm': {
      if (world.stormActive) run.stormSeen = true;
      if (run.stormSeen && !world.stormActive) {
        const broken = world.brokenCount - run.brokenAtStart;
        if (world.partsPlaced >= 10 && broken === 0) {
          run.state = 'won';
          run.message = 'The build stood through the Gale, unbroken.';
        } else {
          run.state = 'failed';
          run.message = broken === 0
            ? 'Too few parts to count as a build.'
            : `${broken} joint${broken === 1 ? '' : 's'} snapped in the Gale.`;
        }
      }
      break;
    }
    case 'raft-the-tide': {
      const cargo = pos(world.cargo);
      if (cargo && cargo.x > 780 && cargo.y < 560) {
        run.state = 'won';
        run.message = 'The raft delivered its cargo to the east quay.';
      } else if (cargo && cargo.y > 700) {
        run.state = 'failed';
        run.message = 'The cargo went to the bottom of the channel.';
      }
      break;
    }
    case 'tower-to-the-beacon': {
      // The beacon light burns at y = 458 on the hill (surface y = 500):
      // the tower's top pin must reach the light, not merely stand on the hill.
      let top = Infinity;
      for (const p of e.particles) {
        if (p.kind === 'removed') continue;
        if (p.x > 1170 && p.y < top) top = p.y;
      }
      if (top <= 460) {
        run.state = 'won';
        run.message = 'The tower touched the beacon light.';
      }
      break;
    }
    case 'break-the-dam': {
      if (world.damBroken) {
        run.state = 'won';
        run.message = 'The dam wall gave way.';
      }
      break;
    }
    case 'catch-the-drift': {
      const c = pos(world.crate);
      if (c && c.y > 700) {
        run.state = 'failed';
        run.message = 'The crate sank before it was caught.';
      } else if (c && world.crateCaught) {
        run.state = 'won';
        run.message = 'The drift crate is caught and held clear of the water.';
      }
      break;
    }
    default:
      break;
  }
  return run.state;
}
