// Where on a man a blow goes, read off his bones as he stands: the cut is turned there, and there he gives.
import { type Object3D, Vector3 } from 'three';
import type { Landing } from '../core/types';

/** Halfway between two bones; a name ending in `_` is the one on the side the blow comes from. */
const BETWEEN: Readonly<Record<Landing, readonly [string, string]>> = {
  high: ['neck_01', 'upperarm_'],
  mid: ['spine_03', 'spine_02'],
  low: ['thigh_', 'calf_'],
  blade: ['lowerarm_r', 'hand_r'],
};

const OTHER = new Vector3();

export function partOf(root: Object3D, on: Landing, left: boolean): Vector3 {
  const [a, b] = BETWEEN[on].map((name) => root.getObjectByName(name.endsWith('_') ? `${name}${left ? 'l' : 'r'}` : name));
  const part = new Vector3();
  if (!a || !b) return root.getWorldPosition(part);
  return a.getWorldPosition(part).lerp(b.getWorldPosition(OTHER), 0.5);
}
