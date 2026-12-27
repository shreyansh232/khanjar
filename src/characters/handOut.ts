// His left hand put out before him on top of whatever else he is doing: palm out, to stop a man, or holding up a folded
// paper to be read, by its lower edge, the fingers behind it and the thumb on its face. The wrist stays straight and
// the elbow by his side.
import { type Mesh, type Object3D, Quaternion, Vector3 } from 'three';
import { type Limb, solveTwoBone } from './ik';
import { Palm } from './palm';
import { passProp, SHEET } from './paper';

/** It goes out and comes back at this share a second. */
const RATE = 4;
/** The sheet from the wrist, m: its lower edge up the hand and its face before the palm. */
const PAPER = { foot: 0.062, before: 0.021 } as const;
/** The thumb comes forward under the foot of the sheet and lies up its face: up the hand from the wrist, aside and before, m. */
const THUMB = { knee: { up: 0.042, side: 0.03, before: 0.032 }, tip: { up: 0.095, side: 0.012, before: 0.034 } } as const;
/** The hand leans this much further up than the forearm: a wrist still straight to the eye, and a sheet that stands. */
const LEAN = 0.45;

const FORWARD = new Vector3();
const LEFT = new Vector3();
const SHOULDER = new Vector3();
const HAND = new Vector3();
const POLE = new Vector3();
const PLACE = new Vector3();
const FINGERS = new Vector3();
const FACE = new Vector3();
const ACROSS = new Vector3();
const FROM = new Vector3();
const TO = new Vector3();
const TURN = new Quaternion();
const WORLD = new Quaternion();
const PARENT = new Quaternion();

/** A finger or the thumb: its joints from the knuckle out. */
type Digit = readonly [Object3D, Object3D, Object3D];

export class HandOut {
  private readonly arm: Limb | null;
  private readonly palm: Palm | null;
  private readonly fingers: readonly Digit[];
  private readonly thumb: Digit | null;
  private paper: Mesh | null = null;
  private weight = 0;
  private wanted = false;
  private shows = false;
  private readonly at = new Vector3();
  private readonly facing = new Vector3();

  constructor(private readonly root: Object3D) {
    const [upper, lower, hand] = ['upperarm_l', 'lowerarm_l', 'hand_l'].map((name) => root.getObjectByName(name));
    this.arm = upper && lower && hand ? { root: upper, mid: lower, end: hand } : null;
    this.palm = hand ? Palm.of(hand) : null;
    this.thumb = digit(root, 'thumb');
    this.fingers = ['index', 'middle', 'ring', 'pinky'].map((name) => digit(root, name)).filter((d) => d !== null);
  }

  /** Out to `at` (world), the wrist; with `paper`, holding one whose face looks that way. Null: back to his side. */
  set(at: { x: number; y: number; z: number } | null, paper?: { x: number; y: number; z: number }): void {
    this.wanted = at !== null;
    if (!at) return;
    this.at.set(at.x, at.y, at.z);
    this.shows = paper !== undefined;
    if (!paper) return;
    this.facing.set(paper.x, paper.y, paper.z).normalize();
    if (!this.paper) this.root.add((this.paper = passProp()));
  }

  apply(dt: number): void {
    this.weight = this.wanted ? Math.min(1, this.weight + dt * RATE) : Math.max(0, this.weight - dt * RATE);
    if (this.paper) this.paper.visible = this.shows && this.weight > 0.3;
    if (this.weight <= 0 || !this.arm) return;
    const forward = FORWARD.set(0, 0, 1).applyQuaternion(this.root.quaternion);
    const left = LEFT.set(1, 0, 0).applyQuaternion(this.root.quaternion);
    const share = this.weight * this.weight * (3 - 2 * this.weight);
    this.arm.root.getWorldPosition(SHOULDER);
    this.arm.end.getWorldPosition(HAND).lerp(this.at, share);
    // Holding a paper the elbow hangs by his side; holding out a hand it goes wide.
    POLE.copy(SHOULDER).addScaledVector(left, this.shows ? 0.12 : 0.4).y -= this.shows ? 0.7 : 0.5;
    if (this.shows) POLE.addScaledVector(forward, -0.15);
    solveTwoBone(this.arm, HAND, POLE);
    if (!this.shows) this.palm?.lay(PLACE.copy(forward).negate(), forward, share);
    else this.hold(share);
  }

  /** The hand in line with the forearm, the sheet standing on up from it. */
  private hold(share: number): void {
    const { arm, paper, thumb } = this;
    arm!.end.getWorldPosition(HAND);
    const up = FINGERS.copy(HAND).sub(arm!.mid.getWorldPosition(FROM)).normalize();
    up.y += LEAN;
    up.normalize();
    const face = FACE.copy(this.facing).addScaledVector(up, -this.facing.dot(up)).normalize();
    this.palm?.turn(up, PLACE.copy(face).negate(), share);
    for (const [knuckle, middle, tip] of this.fingers) {
      aim(knuckle, middle, up, share);
      aim(middle, tip, up, share);
    }
    PLACE.copy(HAND).addScaledVector(up, PAPER.foot + SHEET.tall / 2).addScaledVector(face, PAPER.before);
    this.root.worldToLocal(paper!.position.copy(PLACE));
    // Its own up is the hand's line, so that the foot of it lies across the thumb.
    paper!.up.copy(up);
    paper!.updateMatrixWorld(true);
    paper!.lookAt(PLACE.add(face));
    if (!thumb) return;
    const [root, joint, tip] = thumb;
    const side = ACROSS.crossVectors(up, face).normalize();
    if (root.getWorldPosition(PLACE).sub(HAND).dot(side) < 0) side.negate();
    const toward = (bone: Object3D, child: Object3D, to: { up: number; side: number; before: number }): void => {
      PLACE.copy(HAND).addScaledVector(up, to.up).addScaledVector(side, to.side).addScaledVector(face, to.before);
      aim(bone, child, PLACE.sub(bone.getWorldPosition(SHOULDER)).normalize(), share);
    };
    toward(root, joint, THUMB.knee);
    toward(joint, tip, THUMB.tip);
  }
}

/** Turns `bone` `share` of the way so that `child` lies along `toward` (unit) from it. */
function aim(bone: Object3D, child: Object3D, toward: Vector3, share: number): void {
  bone.getWorldPosition(FROM);
  child.getWorldPosition(TO).sub(FROM).normalize();
  TURN.setFromUnitVectors(TO, toward);
  bone.getWorldQuaternion(WORLD).premultiply(TURN);
  bone.parent!.getWorldQuaternion(PARENT).invert();
  bone.quaternion.slerp(PARENT.multiply(WORLD), share);
  bone.updateMatrixWorld(true);
}

function digit(root: Object3D, name: string): Digit | null {
  const [a, b, c] = [1, 2, 3].map((joint) => root.getObjectByName(`${name}_0${joint}_l`));
  return a && b && c ? [a, b, c] : null;
}
