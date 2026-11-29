// Materials of the salvage yard: five stocks the yard keeps on the racks.
// A material is a trade-off, not a flavour: pine is cheap and snaps, steel
// holds but weighs the build down, rope pulls but never pushes, canvas
// floats, rubber grips. The toolbar charges the build's score by cost, so
// picking the right stock is part of playing well.

export const MATERIALS = {
  pine: {
    id: 'pine',
    name: 'Pine',
    color: '#c69a5b',
    dark: '#8a6a38',
    density: 1.0, // mass per unit length
    strain: 0.14, // snaps at 14% stretch — brittle
    stiffness: 1.0,
    cost: 1,
    blurb: 'Cheap yard pine. Light, quick, snaps if you ask too much.',
  },
  oak: {
    id: 'oak',
    name: 'Oak',
    color: '#7a5230',
    dark: '#54371d',
    density: 1.5,
    strain: 0.22,
    stiffness: 1.0,
    cost: 2,
    blurb: 'Old oak from the wrecked pier. Heavier, holds a real load.',
  },
  steel: {
    id: 'steel',
    name: 'Steel',
    color: '#9aa7b4',
    dark: '#5f6d7a',
    density: 2.6,
    strain: 0.34,
    stiffness: 1.0,
    cost: 4,
    blurb: 'Salvaged hull steel. Heavy as sin, nearly unbreakable.',
  },
  rope: {
    id: 'rope',
    name: 'Rope',
    color: '#d9c08a',
    dark: '#a68f56',
    density: 0.3,
    strain: 0.65, // hemp holds a hanging load; it is the yard's way of hanging things
    stiffness: 0.9,
    cost: 1,
    blurb: 'Hemp rope. Pulls hard, pushes never — it goes slack.',
  },
  canvas: {
    id: 'canvas',
    name: 'Canvas',
    color: '#e8e0c8',
    dark: '#b3a887',
    density: 0.5,
    strain: 0.3,
    stiffness: 0.85,
    cost: 2,
    blurb: 'Sail canvas. Catches wind, holds air, floats a load.',
  },
};

export const MATERIAL_IDS = ['pine', 'oak', 'steel', 'rope', 'canvas'];

/** How much of gravity the water gives back: >1 floats, <1 sinks.
 *  Buoyancy is strong (several gravities) when a pin is under water, so a
 *  raft floats with only a quarter of its pins wet — the way a real hull
 *  rides — instead of sinking until nearly all of it is submerged. */
export const MATERIAL_BUOYANCY = {
  pine: 4.0, // yard pine floats high, barely wet
  oak: 3.0, // old oak sits lower in the water
  steel: 0.1, // hull steel goes straight to the bottom
  rope: 2.0, // hemp rides half under
  canvas: 3.5, // sail canvas rides the waterline
};

/** The six things the yard lets you build with. */
export const PART_TYPES = [
  { id: 'beam', name: 'Beam', key: '1', blurb: 'Drag to lay a beam. Joints snap to nearby pins.' },
  { id: 'wheel', name: 'Wheel', key: '2', blurb: 'Click to drop a wheel. It rolls, it carries, it steers nothing.' },
  { id: 'piston', name: 'Piston', key: '3', blurb: 'Drag to place a piston. It breathes in and out, pushing both ends.' },
  { id: 'balloon', name: 'Balloon', key: '4', blurb: 'Click to float a balloon. It lifts — tie it to something heavy.' },
  { id: 'rope', name: 'Rope', key: '5', blurb: 'Drag to string a rope. Pulls only; slack is free.' },
  { id: 'anchor', name: 'Anchor', key: '6', blurb: 'Click to drop an anchor. Heavy, pinned, holds the line.' },
];

/** Score cost of one placed part, by material and length. */
export function partCost(kind, materialId, lengthPx) {
  const mat = MATERIALS[materialId] ?? MATERIALS.pine;
  const base = { beam: 10, wheel: 25, piston: 30, balloon: 20, rope: 5, anchor: 15 }[kind] ?? 10;
  return Math.round(base * mat.cost * (0.5 + lengthPx / 160));
}
