// How he stops. In the open he plants a foot and lets the run bleed off; short of a drop, in a fight, or when the key
// is turned round at a walk he digs his heels in. Pure maths over the ground it is given.
import type { Vec2 } from './locomotion';
import { PARKOUR, type Vec3 } from './parkour';

export const STOP = {
  /** Heels dug in with a blade in front of him, m/s². */
  fight: 26,
  /** Turning a walk or a fighting step straight back the way it came, m/s². */
  turnBack: 32,
  /** He stops with his middle this far inside a drop, m, braking no harder than `hardest`, m/s². */
  margin: 0.12,
  hardest: 60,
  /** Braking harder than this throws his weight over his feet, by this much force. */
  teeterFrom: 24,
  teeterForce: 0.45,
} as const;

/** Spacing of the looks at the ground ahead, m: finer than any ledge he could stand on. */
const LOOK = 0.15;

type GroundAt = (x: number, z: number, y: number) => number;

/** Metres of floor left along `dir` (unit) before it falls away, looking `reach` ahead; Infinity when it does not. */
export function roomToDrop(groundAt: GroundAt, from: Vec3, dir: Vec2, reach: number): number {
  let floor = from.y;
  for (let d = 0; d <= reach + LOOK; d += LOOK) {
    const next = groundAt(from.x + dir.x * d, from.z + dir.z * d, floor);
    if (floor - next >= PARKOUR.edgeDrop) return Math.max(0, d - LOOK);
    floor = next;
  }
  return Infinity;
}

/** Length of an ordinary stop from `speed`, m. */
export function stopLength(speed: number, brake: number): number {
  return speed ** 2 / (2 * brake);
}

/** How hard he brakes, m/s², from `speed` with `room` metres of floor ahead: `usual`, or whatever stops him short of it. */
export function brakeFor(speed: number, room: number, usual: number): number {
  const left = room - STOP.margin;
  if (left <= 0) return STOP.hardest;
  return Math.min(STOP.hardest, Math.max(usual, stopLength(speed, 1) / left));
}
