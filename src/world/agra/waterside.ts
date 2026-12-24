// The river's edge as something to walk on: the low bank, the shallows, where it gets too deep, and the boats drawn up
// along the strand below the fort. The ghat and the stone landing add their own.
import { bankBoxes, deepWater } from './river';
import { addBoat, type BoatSpec } from './boats';
import type { CityKit } from './cityKit';

/** Along the strand and out in the stream; those under sail lie beyond the depth anyone can wade. */
const BOATS: readonly BoatSpec[] = [
  { kind: 'dugout', x: -188.6, z: 16 },
  { kind: 'dugout', x: -189.4, z: 9.2, turned: true },
  { kind: 'ferry', x: -190.6, z: -22 },
  { kind: 'dugout', x: -188.4, z: -34, turned: true },
  { kind: 'lighter', x: -222, z: 34, sail: true },
  { kind: 'lighter', x: -238, z: -52, sail: true, turned: true },
  { kind: 'ferry', x: -214, z: -8, turned: true },
  { kind: 'dugout', x: -206, z: 62 },
  { kind: 'lighter', x: -246, z: 118 },
];

export function addWaterside(kit: CityKit): void {
  for (const box of bankBoxes()) kit.collide(box, 'bank');
  for (const box of deepWater()) kit.collide(box, 'bounds');
  for (const b of BOATS) addBoat(kit, b);
}
