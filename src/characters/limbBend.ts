// Which way a pinned knee or elbow bends: a man on his feet, a climber posed by hand, or as a captured climb has it.
import { Quaternion, Vector3 } from 'three';
import type { Wall } from '../core/types';
import { type Limb, solveTwoBone } from './ik';

/**
 * On a wall posed by hand his knees and elbows point this way from hip and shoulder: up, out to the side, and ahead.
 * Straight ahead they would be in the stone; bent as the clip has them, they would flip over whenever a hand passes the
 * shoulder.
 */
const ON_A_WALL = { knee: { up: 0.35, out: 0.8, ahead: 0.35 }, elbow: { up: -0.4, out: 0.6, ahead: -0.3 } } as const;
/** A nearly straight limb has hardly a bend of its own to keep: this much of a climber's settles which way it goes, m. */
const STRAIGHT = 0.02;
/** A knee keeps this far out of the stone, m; one that would not is swung out to its side by steps of this, m. */
const KNEE = { clear: 0.07, swing: 0.15, tries: 3 } as const;

const POLE = new Vector3();
const JOINT = new Vector3();
const WAY = new Vector3();
const HIP = new Quaternion();
const SHIN = new Quaternion();

export interface Joint {
  limb: Limb;
  arm: boolean;
  /** His left arm or leg. */
  left: boolean;
}

/** A man on his feet: elbows back and down, knees ahead. */
export function standingPole({ limb, arm }: Joint, ahead: Vector3): Vector3 {
  limb.mid.getWorldPosition(POLE).addScaledVector(ahead, arm ? -0.4 : 0.5).y += arm ? -0.3 : 0.1;
  return POLE;
}

/** The way a climber's joint goes, unit: up or down, out to its own side, ahead or back. */
function climbersWay({ arm, left }: Joint, ahead: Vector3): Vector3 {
  const way = arm ? ON_A_WALL.elbow : ON_A_WALL.knee;
  const out = left ? way.out : -way.out;
  WAY.copy(ahead).multiplyScalar(way.ahead);
  WAY.x += ahead.z * out;
  WAY.z -= ahead.x * out;
  WAY.y += way.up;
  return WAY.normalize();
}

/**
 * On a wall: `forced` (0..1) is how much of a climber's bend it takes over the clip's own, so that it does not jump there
 * while the limb is still on its way.
 */
export function wallPole(joint: Joint, ahead: Vector3, forced: number): Vector3 {
  const { limb } = joint;
  limb.root.getWorldPosition(JOINT);
  const way = climbersWay(joint, ahead);
  const own = limb.mid.getWorldPosition(POLE).addScaledVector(way, STRAIGHT).sub(JOINT).normalize();
  return own.lerp(way, forced).add(JOINT);
}

/** Bends the limb to `target`, a knee swung as far aside as it takes to stay out of the stone. */
export function solveClear(joint: Joint, target: Vector3, pole: Vector3, wall: Wall, ahead: Vector3): void {
  const { limb, arm, left } = joint;
  HIP.copy(limb.root.quaternion);
  SHIN.copy(limb.mid.quaternion);
  for (let tries = 0; ; tries++) {
    solveTwoBone(limb, target, pole);
    if (arm || tries === KNEE.tries) return;
    if (limb.mid.getWorldPosition(JOINT).sub(wall.face).dot(wall.normal) >= KNEE.clear) return;
    const out = left ? KNEE.swing : -KNEE.swing;
    pole.x += ahead.z * out;
    pole.z -= ahead.x * out;
    pole.addScaledVector(wall.normal, KNEE.swing);
    limb.root.quaternion.copy(HIP);
    limb.mid.quaternion.copy(SHIN);
    limb.root.updateMatrixWorld(true);
  }
}
