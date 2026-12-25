// A cloth bag at the hip on a band round the waist: what a clerk of passes carries them in, and what the street knows
// him by. Pinned to the pelvis, so it goes where he goes.
import { BoxGeometry, CylinderGeometry, Group, Matrix4, type Object3D } from 'three';
import { fuse, material, part, shared } from './props';
import { attachAtWorld, worldPosition } from './rig';

/** Out from the middle of the body, clear of a full skirt, and a little below the hip bone, m. */
const OUT = 0.27;
const DOWN = 0.06;
const SIZE = { deep: 0.13, high: 0.27, wide: 0.3 } as const;

/** Hangs a bag of `color` at the left hip of the person `root`, who must still be in his rest pose. */
export function wearSatchel(root: Object3D, color: number): void {
  const bag = new Group();
  const cloth = material(color, 0, 0.9);
  const box = shared('satchel', () => new BoxGeometry(SIZE.deep, SIZE.high, SIZE.wide));
  const flap = shared('satchel-flap', () => new BoxGeometry(SIZE.deep + 0.02, SIZE.high * 0.4, SIZE.wide + 0.02));
  const band = shared('satchel-band', () => new CylinderGeometry(OUT - 0.05, OUT - 0.05, 0.05, 20, 1, true));
  bag.add(part(box, cloth), part(flap, material(0x6e1812, 0, 0.9), SIZE.high * 0.31));
  const belt = part(band, cloth, SIZE.high / 2 + 0.04);
  belt.position.x = -OUT;
  belt.scale.z = 0.75;
  bag.add(belt);
  root.updateMatrixWorld(true);
  const hip = worldPosition(root, 'pelvis').y - root.position.y;
  const at = new Matrix4().makeTranslation(OUT, hip - DOWN, 0.02).premultiply(root.matrixWorld);
  attachAtWorld(root.getObjectByName('pelvis')!, fuse(bag), at);
}
