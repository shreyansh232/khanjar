// What a blow does to the man it lands on, and steel on steel to both: thrown the way it drives him, at the height it
// came in. It is laid over whatever he is doing, so that it goes on while he already answers.
import { Quaternion, Vector3 } from 'three';
import type { Landing } from '../../core/types';
import { boneIndex, type Pose, turnBone } from './pose';
import { REELS } from './reelShapes';

export const REEL = {
  /** Share of the whole that shows on the frame of contact; all of it by `peak`, held to `held`, gone by `over`, s. */
  jolt: 0.45,
  peak: 0.08,
  held: 0.14,
  over: 0.5,
  /** A blow's force makes it `base + each × force` of the whole, within these. */
  base: 0.45,
  each: 0.55,
  least: 0.6,
  most: 1.4,
  /** More than these at once are not told apart. */
  layers: 3,
  /**
   * A push this much sideways counts as this many times as much: a blow is seen from behind by how he is thrown to
   * one side, hardly by how far back.
   */
  sideways: 2,
} as const;

interface Blow {
  on: Landing;
  /** How much of the push goes to his left and how much back, of 1. */
  side: number;
  back: number;
  size: number;
  since: number;
}

const bones = (...names: string[]): number[] => names.map(boneIndex);
const PELVIS = boneIndex('pelvis');
const TRUNK = bones('spine_01', 'spine_02', 'spine_03');
/** What hangs from the top of the trunk, each from its root outward. */
const LIMBS = [bones('neck_01', 'Head'), bones('clavicle_l', 'upperarm_l', 'lowerarm_l'), bones('clavicle_r', 'upperarm_r', 'lowerarm_r')];

const TURN = new Vector3();
const HIPS = new Vector3();
const PARENT = new Quaternion();
const SHOULDERS = new Quaternion();

/** How much of a blow shows `since` s after it landed, 0..1. */
export function reelAt(since: number): number {
  const { jolt, peak, held, over } = REEL;
  if (since < peak) return jolt + (1 - jolt) * smooth(since / peak);
  return since < held ? 1 : 1 - smooth((since - held) / (over - held));
}

export class Reel {
  private blows: Blow[] = [];
  private readonly frameInverse: Quaternion;
  private readonly turns = new Map<number, Vector3>();

  /** `frame`: the pelvis's parent in the character's frame; `unit`: metres per unit of the pose's pelvis position. */
  constructor(private readonly frame: Quaternion, private readonly unit: number) {
    this.frameInverse = frame.clone().invert();
  }

  /** A blow of `force` (1: a solid cut) driving him toward `push` (unit, own frame) lands `on` him. */
  strike(push: Vector3, force: number, on: Landing): void {
    const size = Math.min(REEL.most, Math.max(REEL.least, REEL.base + REEL.each * force));
    const side = Math.max(-1, Math.min(1, push.x * REEL.sideways));
    this.blows.push({ on, side, back: -push.z, size, since: 0 });
    if (this.blows.length > REEL.layers) this.blows.shift();
  }

  update(dt: number): void {
    for (const blow of this.blows) blow.since += dt;
    this.blows = this.blows.filter((blow) => blow.since < REEL.over);
  }

  /** Adds what still shows of it all to `pose`. */
  apply(pose: Pose): void {
    if (this.blows.length === 0) return;
    this.add();
    this.shift(pose);
    PARENT.copy(this.frame);
    for (const bone of [PELVIS, ...TRUNK]) this.turn(pose, bone);
    SHOULDERS.copy(PARENT);
    for (const limb of LIMBS) {
      PARENT.copy(SHOULDERS);
      for (const bone of limb) this.turn(pose, bone);
    }
  }

  private turn(pose: Pose, bone: number): void {
    turnBone(pose, bone, this.turns.get(bone) ?? TURN.set(0, 0, 0), PARENT);
  }

  /** Sums every blow's turns per bone, and where the hips are taken (HIPS, m). */
  private add(): void {
    for (const turn of this.turns.values()) turn.set(0, 0, 0);
    HIPS.set(0, 0, 0);
    for (const { on, side, back, size, since } of this.blows) {
      const shown = size * reelAt(since);
      const shape = REELS[on];
      HIPS.addScaledVector(TURN.fromArray(shape.hips.side), side * shown).addScaledVector(TURN.fromArray(shape.hips.back), back * shown);
      for (const [bone, part] of shape.bones) {
        let turn = this.turns.get(bone);
        if (!turn) this.turns.set(bone, (turn = new Vector3()));
        if (part.side) turn.addScaledVector(TURN.fromArray(part.side), side * shown);
        if (part.back) turn.addScaledVector(TURN.fromArray(part.back), back * shown);
      }
    }
  }

  private shift(pose: Pose): void {
    HIPS.divideScalar(this.unit).applyQuaternion(this.frameInverse);
    pose.pelvis[0] += HIPS.x;
    pose.pelvis[1] += HIPS.y;
    pose.pelvis[2] += HIPS.z;
  }
}

function smooth(t: number): number {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
}
