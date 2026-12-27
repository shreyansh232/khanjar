// The hold in the held man's own terms: how far ahead of him, to his left and up each thing is. Pure.
import { Vector3 } from 'three';

export interface Point { readonly x: number; readonly y: number; readonly z: number }
/** Ahead, left and up, m. */
export type Offset = readonly [ahead: number, left: number, up: number];

export const HOLD = {
  /** Where Arman stands, from the man's feet: chest to back, his face to come out over the man's left shoulder. */
  stands: [-0.27, 0.05, 0] as Offset,
  /** His right fist, from the man's neck, and where the blade points from it: across the throat; let down, under it. */
  fist: [0.095, -0.13, 0.02] as Offset,
  eased: [0.13, -0.15, -0.09] as Offset,
  blade: [0.1, 1, 0.04] as Offset,
  /** His left hand, from the man's upper back: round him, on the far side of his chest. */
  chest: [0.15, -0.04, 0.04] as Offset,
  /** Where his elbows go, from each shoulder: out to the sides, or his arms would be in the man. */
  elbowRight: [0.1, -0.6, 0.1] as Offset,
  elbowLeft: [0.25, 0.6, -0.1] as Offset,
  /** The man's hands from his own shoulder (left of it for the left one): startled, then held up empty. */
  startled: [0.3, 0.12, -0.34] as Offset,
  raised: [0.24, 0.13, 0.17] as Offset,
  /** And his elbows. */
  manElbow: [0.2, 0.3, -0.5] as Offset,
} as const;

/** The same offset on a man's right side. */
export const mirrored = ([ahead, left, up]: Offset): Offset => [ahead, -left, up];

/** The point `offset` from `from`, for a man who faces `facing` (0: +z, a quarter turn: +x). */
export function beside(from: Point, facing: number, [ahead, left, up]: Offset, out = new Vector3()): Vector3 {
  const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
  return out.set(from.x + sin * ahead + cos * left, from.y + up, from.z + cos * ahead - sin * left);
}

/** A way (not a place): the same, from nowhere, made one long. */
export const wayOf = (facing: number, offset: Offset, out = new Vector3()): Vector3 =>
  beside({ x: 0, y: 0, z: 0 }, facing, offset, out).normalize();

/** Half of what counts as to a man's face: narrow, for he half turns to whoever steps up beside him. */
const TO_HIS_FACE = Math.PI / 5;

/** `from` is before the eyes of a man who faces `facing`; from anywhere else an arm can be got round him. */
export function facesHim(man: Point, facing: number, from: Point): boolean {
  const off = Math.atan2(from.x - man.x, from.z - man.z) - facing;
  return Math.cos(off) > Math.cos(TO_HIS_FACE);
}

/** `from` is behind a man who faces `facing`: out of the sight he has without turning his head. */
export function isBehind(man: Point, facing: number, from: Point): boolean {
  const off = Math.atan2(from.x - man.x, from.z - man.z) - facing;
  return Math.cos(off) < Math.cos((Math.PI * 2) / 3);
}
