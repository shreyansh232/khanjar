// His left hand put out before him on top of whatever else he is doing: palm out, to stop a man, or with a paper held
// up in it to be read.
import { BoxGeometry, CylinderGeometry, Group, type Object3D, Vector3 } from 'three';
import { type Limb, solveTwoBone } from './ik';
import { Palm } from './palm';
import { fuse, material, part, shared } from './props';

/** It goes out and comes back at this share a second. */
const RATE = 4;
/** The paper stands this far past the wrist and above it, m. */
const PAPER = { past: 0.05, above: 0.04 } as const;

const FORWARD = new Vector3();
const LEFT = new Vector3();
const SHOULDER = new Vector3();
const HAND = new Vector3();
const POLE = new Vector3();
const PLACE = new Vector3();

export class HandOut {
  private readonly arm: Limb | null;
  private readonly palm: Palm | null;
  private paper: Group | null = null;
  private weight = 0;
  private wanted = false;
  private shows = false;
  private readonly at = new Vector3();
  private readonly facing = new Vector3();

  constructor(private readonly root: Object3D) {
    const [upper, lower, hand] = ['upperarm_l', 'lowerarm_l', 'hand_l'].map((name) => root.getObjectByName(name));
    this.arm = upper && lower && hand ? { root: upper, mid: lower, end: hand } : null;
    this.palm = hand ? Palm.of(hand) : null;
  }

  /** Out to `at` (world), the wrist; with `paper`, holding one whose face looks that way. Null: back to his side. */
  set(at: { x: number; y: number; z: number } | null, paper?: { x: number; y: number; z: number }): void {
    this.wanted = at !== null;
    if (!at) return;
    this.at.set(at.x, at.y, at.z);
    this.shows = paper !== undefined;
    if (!paper) return;
    this.facing.set(paper.x, paper.y, paper.z);
    if (!this.paper) this.root.add((this.paper = paperProp()));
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
    POLE.copy(SHOULDER).addScaledVector(left, 0.4).y -= 0.5;
    solveTwoBone(this.arm, HAND, POLE);
    if (!this.shows) this.palm?.lay(PLACE.copy(forward).negate(), forward, share);
    else this.lift(forward);
  }

  private lift(forward: Vector3): void {
    const paper = this.paper!;
    this.arm!.end.getWorldPosition(PLACE).addScaledVector(forward, PAPER.past).y += PAPER.above;
    this.root.worldToLocal(paper.position.copy(PLACE));
    paper.updateMatrixWorld(true);
    paper.lookAt(PLACE.add(this.facing));
  }
}

/** A written sheet with a red seal at its foot, facing Z. */
function paperProp(): Group {
  const sheet = new Group();
  sheet.add(part(shared('pass-sheet', () => new BoxGeometry(0.23, 0.17, 0.004)), material(0xfaf3dc, 0, 0.9)));
  const ink = material(0x3b2c1e, 0, 0.9);
  // A dark edge, or the sheet is lost against the pale ground.
  sheet.add(part(shared('pass-edge', () => new BoxGeometry(0.245, 0.185, 0.002)), ink));
  for (const [i, wide] of [0.16, 0.13, 0.15].entries()) {
    const line = part(shared(`pass-line-${i}`, () => new BoxGeometry(wide, 0.007, 0.006)), ink);
    line.position.y = 0.045 - i * 0.025;
    sheet.add(line);
  }
  const seal = part(shared('pass-seal', () => new CylinderGeometry(0.026, 0.026, 0.008, 12).rotateX(Math.PI / 2)), material(0x9b1c12, 0, 0.6));
  seal.position.set(0.05, -0.04, 0);
  sheet.add(seal);
  return fuse(sheet);
}
