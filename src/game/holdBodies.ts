// The two bodies in the hold, bent after their clips have posed them: Arman's left arm round the man and his khanjar
// across the man's throat; the man's chin up from it and his hands before him, then held up empty.
import { type Object3D, Quaternion, Vector3 } from 'three';
import { type Limb, solveTwoBone } from '../characters/ik';
import { BLADE_IN_HAND } from '../characters/template';
import { turnHand } from './handTurn';
import { beside, HOLD, mirrored, type Offset, wayOf } from './holdPose';

/** How far the men's trunks bend for it, rad: Arman leans in with his head to the left, the man draws his chin up. */
const BEND = { lean: 0.14, over: 0.16, head: 0.3, chin: 0.2, down: 0.3, round: 0.35 } as const;

/** How far on each thing is, 0..1. */
export interface Holding {
  /** The hold itself, over both clips. */
  weight: number;
  /** The man's hands, held up empty. */
  raised: number;
  /** Arman's eyes on them. */
  looking: number;
  /** The blade let down from the throat. */
  eased: number;
}
const UP: Offset = [0, 0, 1];
const AHEAD: Offset = [1, 0, 0];
const BACK: Offset = [-1, 0, 0];
const RIGHT: Offset = [0, -1, 0];

const TURN = new Quaternion();
const PARENT = new Quaternion();
const AXIS = new Vector3();
const GOAL = new Vector3();
const POLE = new Vector3();
const AT = new Vector3();
const FIST = new Vector3();
const GRIP = new Vector3();
const WRIST = new Vector3();
const ALONG = new Vector3();

type Side = 'l' | 'r';

/** A man's bones, by name. */
class Figure {
  private readonly bones = new Map<string, Object3D>();

  constructor(private readonly root: Object3D) {}

  bone(name: string): Object3D {
    let bone = this.bones.get(name);
    if (!bone) this.bones.set(name, (bone = this.root.getObjectByName(name)!));
    return bone;
  }

  at(name: string, out: Vector3): Vector3 {
    return this.bone(name).getWorldPosition(out);
  }

  arm(side: Side): Limb {
    return { root: this.bone(`upperarm_${side}`), mid: this.bone(`lowerarm_${side}`), end: this.bone(`hand_${side}`) };
  }

  /** Turns a bone about `axis` (world, unit) by `angle`. */
  bend(name: string, axis: Vector3, angle: number): void {
    const bone = this.bone(name);
    bone.getWorldQuaternion(TURN).premultiply(PARENT.setFromAxisAngle(axis, angle));
    bone.quaternion.copy(bone.parent!.getWorldQuaternion(PARENT).invert().multiply(TURN));
    bone.updateMatrixWorld(true);
  }
}

export class HoldBodies {
  private readonly arman: Figure;
  private readonly man: Figure;

  constructor(arman: Object3D, man: Object3D) {
    this.arman = new Figure(arman);
    this.man = new Figure(man);
  }

  /** Lays the hold over both, the man facing `facing`. */
  pose(facing: number, { weight, raised, looking, eased }: Holding): void {
    if (weight <= 0) return;
    this.lean(facing, weight);
    this.look(facing, weight * looking);
    this.manArms(facing, weight, raised);
    this.leftRound(facing, weight);
    this.blade(facing, weight, eased);
  }

  /** Arman bends his head round the man to see what is in his hands. */
  private look(facing: number, weight: number): void {
    this.arman.bend('neck_01', wayOf(facing, [0, 1, 0], AXIS), BEND.down * weight);
    this.arman.bend('neck_01', AXIS.set(0, 1, 0), -BEND.round * weight);
  }

  private lean(facing: number, weight: number): void {
    const left = wayOf(facing, [0, 1, 0], AXIS);
    this.man.bend('neck_01', left, -BEND.chin * weight);
    this.arman.bend('spine_02', left, BEND.lean * weight);
    const ahead = wayOf(facing, AHEAD, AXIS);
    this.arman.bend('spine_02', ahead, -BEND.over * weight);
    this.arman.bend('neck_01', ahead, -BEND.head * weight);
  }

  private manArms(facing: number, weight: number, raised: number): void {
    for (const side of ['l', 'r'] as const) {
      const own = side === 'l' ? (o: Offset) => o : mirrored;
      const shoulder = this.man.at(`upperarm_${side}`, AT);
      beside(shoulder, facing, own(HOLD.startled), GOAL).lerp(beside(shoulder, facing, own(HOLD.raised), GRIP), raised);
      beside(shoulder, facing, own(HOLD.manElbow), POLE);
      const limb = this.man.arm(side);
      solveTwoBone(limb, limb.end.getWorldPosition(WRIST).lerp(GOAL, weight), POLE);
      // Palms forward, fingers up: there is nothing in them.
      turnHand(limb.end, wayOf(facing, UP, FIST), wayOf(facing, BACK, GRIP), weight);
    }
  }

  private leftRound(facing: number, weight: number): void {
    const limb = this.arman.arm('l');
    beside(this.man.at('spine_03', AT), facing, HOLD.chest, GOAL);
    beside(limb.root.getWorldPosition(AT), facing, HOLD.elbowLeft, POLE);
    solveTwoBone(limb, limb.end.getWorldPosition(WRIST).lerp(GOAL, weight), POLE);
    // Laid on him, fingers round toward his far side.
    turnHand(limb.end, wayOf(facing, RIGHT, FIST), wayOf(facing, AHEAD, GRIP), weight);
  }

  /** His fist beside the man's neck, the blade from it across the throat. */
  private blade(facing: number, weight: number, eased: number): void {
    const limb = this.arman.arm('r');
    const blade = limb.end.getObjectByName(BLADE_IN_HAND);
    if (!blade) return;
    const neck = this.man.at('neck_01', AT);
    beside(neck, facing, HOLD.fist, FIST).lerp(beside(neck, facing, HOLD.eased, GOAL), eased);
    beside(limb.root.getWorldPosition(AT), facing, HOLD.elbowRight, POLE);
    limb.end.getWorldPosition(WRIST);
    const want = wayOf(facing, HOLD.blade, ALONG);
    // The grip is a hand's breadth past the wrist, wherever turning the hand puts it: aimed, turned, and aimed again.
    GOAL.copy(FIST);
    for (let pass = 0; pass < 2; pass++) {
      solveTwoBone(limb, AT.copy(WRIST).lerp(GOAL, weight), POLE);
      this.aim(limb.end, blade, want, weight);
      blade.getWorldPosition(GRIP);
      GOAL.copy(FIST).sub(GRIP).add(limb.end.getWorldPosition(AT));
    }
    solveTwoBone(limb, AT.copy(WRIST).lerp(GOAL, weight), POLE);
    this.aim(limb.end, blade, want, weight);
  }

  /** Turns the hand until what it holds points along `want`. */
  private aim(hand: Object3D, blade: Object3D, want: Vector3, weight: number): void {
    const now = AXIS.set(0, 1, 0).applyQuaternion(blade.getWorldQuaternion(TURN));
    const delta = PARENT.identity().slerp(TURN.setFromUnitVectors(now, want), weight);
    hand.getWorldQuaternion(TURN).premultiply(delta);
    hand.quaternion.copy(hand.parent!.getWorldQuaternion(PARENT).invert().multiply(TURN));
    hand.updateMatrixWorld(true);
  }
}
