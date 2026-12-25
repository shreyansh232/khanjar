// A step along a ledge, played from its clip: the leading hand goes out, the other closes up, the feet follow one at a
// time. (Of it only the hips' swing and the turns of trunk and head are captured; the step itself is planned by
// tools/clips/shimmy.py.) Here is where his root, hands and soles are at every moment of it, and how its time runs:
// backwards when the other way is held, hurried when nothing is.
import { Vector3 } from 'three';
import { SHIMMY } from '../characters/motion/climbClips';
import { events } from '../core/events';
import type { ShimmyAnim, Wall } from '../core/types';
import { facePoint, type LedgeFace } from '../world/ledges';
import type { Frame, Move } from './ledgeMoves';
import { ramp } from './ledgePath';
import { BRACED, BY_THE_HANDS, type Hand, type Pose, bodyPoint, wristTarget } from './ledgePose';
import { riseAt } from './reachUp';

/** How far out from the wall, and up, a hand and a sole go on their way, at the middle of it, m: as the clip has it. */
const HAND_WAY = { out: 0.11, up: -0.07 };
const SOLE_WAY = { out: 0.04, up: 0.04 };
/** Where his ankles are as he hangs braced: this far to the side of his middle and above his root, m. */
const ANKLE = { aside: 0.14, up: 0.19 };
/** The step's time turns from forwards to backwards, or speeds up, at this rate, 1/s. */
const TURNING = 12;
/** With nothing held he finishes the step this much faster. */
const HURRY = 1.6;
/** A step out of a hang sets off this slowly. */
export const SET_OUT = 0.5;

const HANDS: readonly Hand[] = ['L', 'R'];
const NORMAL = new Vector3();

/** Where his ankles stand once he hangs as `pose` has it. */
export function stanceAt(face: LedgeFace, wall: Wall, pose: Pose): Record<Hand, Vector3> {
  const y = bodyPoint(face, pose).y + ANKLE.up;
  const stand = (u: number) => {
    const at = facePoint(face, u, y, 0);
    const out = new Vector3();
    wall.foothold(new Vector3(at.x, at.y, at.z), out);
    return out;
  };
  return { L: stand(pose.bodyU - ANKLE.aside), R: stand(pose.bodyU + ANKLE.aside) };
}

/**
 * Runs the step's time on by `dt`. `way` is the direction it goes along the row, `held` the direction the keys ask
 * for (0: none).
 */
export function runStep(m: Move, way: number, held: number, dt: number): void {
  const wanted = held === way ? 1 : held === 0 ? HURRY : -1;
  m.rate += Math.sign(wanted - m.rate) * Math.min(Math.abs(wanted - m.rate), TURNING * dt);
  m.t += (m.rate * dt) / m.duration;
}

/** `from` to `to`, out from the wall and up or down on the way. */
function path(from: Vector3, to: Vector3, k: number, way: { out: number; up: number }): Vector3 {
  const arc = Math.sin(Math.PI * k);
  const at = from.clone().lerp(to, k).addScaledVector(NORMAL, way.out * arc);
  at.y += way.up * arc;
  return at;
}

export function shimmyFrame(face: LedgeFace, m: Move): Frame {
  const timing = SHIMMY[m.lead];
  const t = Math.min(1, Math.max(0, m.t));
  const feet = m.fromPos.clone().lerp(bodyPoint(face, m.to), riseAt(timing.travel, t)).add(m.carry);
  NORMAL.set(face.normal.x, 0, face.normal.z);
  const wrists = {} as Record<Hand, Vector3>;
  for (const hand of HANDS) {
    const [off, on] = hand === m.lead ? timing.lead : timing.trail;
    wrists[hand] = path(m.fromHands[hand], wristTarget(face, m.to.grips[hand]), ramp(t, off, on), HAND_WAY);
    if (t >= on && !m.gripped.has(hand)) {
      m.gripped.add(hand);
      events.emit('grip', { at: wrists[hand].clone(), hand });
    }
  }
  const { shelf } = face.rows[m.to.bodyRow];
  const frame = { feet, wrists, clipTime: t * timing.duration, pin: 'clip', finished: false } as const;
  // Under the deep chhajja there is nothing to stand on: his legs hang, and swing as the clip has them.
  if (shelf) return { ...frame, anim: `shimmyFree${m.lead}` satisfies ShimmyAnim, share: BY_THE_HANDS };
  const soles = {} as Record<Hand, Vector3>;
  for (const side of HANDS) {
    const [off, on] = timing.feet[side];
    soles[side] = path(m.soles!.from[side], m.soles!.to[side], ramp(t, off, on), SOLE_WAY);
  }
  return { ...frame, anim: `shimmy${m.lead}` satisfies ShimmyAnim, soles, share: BRACED };
}
