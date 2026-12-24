// How much of a likeness a lens gets from where it stands: a face reads well from some sides and not at all from others.
import { MathUtils, Vector3 } from 'three';
import type { Face } from './performer';

/** Farther round than this, degrees, is behind him. */
const PROFILE = 90;
/** A face that looks up this steeply belongs to a man on his back. */
const TO_THE_SKY = 0.5;
/** What a view of a man on his back is still worth when the face of the man bending over him is turned away. */
const BENT_OVER = 0.04;

/**
 * How well a face reads from `eye`: best at three-quarters, fair in profile, nothing from behind; and from about its own
 * height rather than from over the brow, where the turban begins to cover the eyes at some forty degrees.
 */
export function facing(face: Face, eye: Vector3, helmet = false): number {
  const to = TO_EYE.subVectors(eye, face.at).normalize();
  const over = MathUtils.radToDeg(Math.asin(MathUtils.clamp(to.dot(face.up), -1, 1)));
  const angle = MathUtils.radToDeg(face.dir.angleTo(to));
  return (helmet ? pastTheMail(angle) : turned(angle)) * brow(over, onHisBack(face) ? -64 : -45);
}

/** Whether there is more of his cheek and turban to see from `eye` than of his face. */
export const turnedFrom = (face: Face, eye: Vector3): boolean => MathUtils.radToDeg(face.dir.angleTo(TO_EYE.subVectors(eye, face.at))) >= PROFILE;

export const onHisBack = (face: Face): boolean => face.dir.y > TO_THE_SKY;

/** Whoever bends over a man on the floor looks away from any lens that sees that man's face: the picture is the fallen man's. */
export function facingBoth(a: Face, b: Face, eye: Vector3): number {
  const [first, second] = onHisBack(b) ? [b, a] : [a, b];
  if (!onHisBack(first)) return Math.sqrt(facing(a, eye) * facing(b, eye));
  return facing(first, eye) * MathUtils.lerp(BENT_OVER, 1, facing(second, eye));
}

function turned(angle: number): number {
  if (angle < 14) return 0.75;
  if (angle < 50) return 1;
  if (angle < 78) return 0.8;
  if (angle < PROFILE) return 0.4;
  return 0.02;
}

/** Between the two sides of a mail curtain, which covers the cheeks. */
function pastTheMail(angle: number): number {
  if (angle < 38) return 1;
  if (angle < 55) return 0.6;
  return 0.05;
}

/** `under`: from farther below than this, degrees, there is only chin to see. A man on his back holds his head up, and shows more. */
function brow(over: number, under: number): number {
  if (over < under) return 0.4;
  if (over < 12) return 1;
  if (over < 25) return 0.8;
  if (over < 38) return 0.35;
  return 0.05;
}

const TO_EYE = new Vector3();
