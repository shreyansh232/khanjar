// Shared cast, names and staging helpers for the scene scripts.
import type { Vector3 } from 'three';
import type { Vec3 } from '../keyframes';
import type { Vec2 } from '../types';

/** Speaker names as they appear on the subtitle panel. */
export const SPEAKER = {
  arman: 'Arman',
  elder: 'Dayaram',
  mark: 'Rai Mukund',
  clerk: 'The clerk',
  father: 'Jafar Beg',
  deputy: 'Ghazanfar, the naib-kotwal',
  watchman: 'A watchman',
  mason: 'The mason',
} as const;

/** Variant seeds that give each staged person a fixed look (see characters/variants.ts). */
export const SEED = {
  /** Madder-red coat, white turban and sash: Mirza Jafar Beg, the murdered subahdar. */
  father: 490,
  /** An old man in an indigo coat, white turban and shawl, so that nobody takes him for Arman: Dayaram, elder of the Qasid. */
  elder: 400,
  killerA: 3,
  killerB: 8,
  deputy: 1,
  watchman: 6,
  /** Turmeric coat: the clerk who keeps Rai Mukund's book, the same man as at his desk (game/mission.ts). */
  clerk: 500,
  /** The mason from the cells who asked too much: the same face as there (game/prisoners.ts). */
  mason: 79,
} as const;

/** Facing (rotation about Y) from `from` toward `to`; 0 faces +Z. */
export function facingToward(from: Vec2, to: Vec2): number {
  return Math.atan2(to[0] - from[0], to[1] - from[1]);
}

/** A ground point (x, z) of a vector. */
export function flat(v: Vector3): Vec2 {
  return [v.x, v.z];
}

/** World point from a ground point, `ahead` metres along `facing`, `right` metres to its right, `up` high. */
export function around(origin: Vec2, facing: number, ahead: number, right: number, up: number): Vec3 {
  const fx = Math.sin(facing);
  const fz = Math.cos(facing);
  // Right of a facing is the forward vector turned a quarter clockwise seen from above: (-fz, fx).
  return [origin[0] + fx * ahead - fz * right, up, origin[1] + fz * ahead + fx * right];
}
