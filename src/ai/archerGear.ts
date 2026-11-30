// An archer's bow, nocked arrow and quiver, and the draw pose. The rig has no bow clip, so the draw is done
// with limb IK: the left hand holds the bow out along the aim, the right hand pulls the string to the chin.
// The quiver rides on the character; the bow is a scene object that follows the left hand (or the IK
// target while drawing) so it can point exactly along the aim.
import { Matrix4, type Object3D, Quaternion, type Scene, Vector3 } from 'three';
import { arrowProp, ARROW_LENGTH, bowProp, quiverProp, STRING_REST } from '../characters/rangedProps';
import type { Character, LimbTargets } from '../core/types';

/** The bow hand reaches this far from the chin along the aim, m. */
const BOW_REACH = 0.62;
/** The string-hand anchor sits this far below the head's centre and to the bow side of it, m. */
const ANCHOR_DROP = 0.09;
const ANCHOR_SIDE = 0.04;
/** The arrow leaves from this far ahead of the bow hand, m. */
const MUZZLE = 0.3;
/** A carried bow tilts back by this much, rad. */
const CARRY_TILT = 0.2;
const UP = new Vector3(0, 1, 0);
const RIGHT_AXIS = new Vector3(1, 0, 0);
const bowUp = new Vector3();
const bowRight = new Vector3();
const bowTop = new Vector3();

const aimDir = new Vector3();
const side = new Vector3();
const anchor = new Vector3();
const restNock = new Vector3();
const matrix = new Matrix4();
const nockLocal = new Vector3();
const inverse = new Quaternion();
const tilt = new Quaternion();

export class ArcherGear {
  private readonly bow = bowProp();
  private readonly nocked = arrowProp();
  private readonly quiver = quiverProp();
  private readonly targets: LimbTargets = { handL: new Vector3(), handR: new Vector3() };
  private readonly bones: Record<'head' | 'hand', Object3D | undefined>;
  private shown = true;
  private fallen = false;

  constructor(scene: Scene, private readonly character: Character) {
    const { root } = character;
    this.quiver.position.set(-0.09, 1.16, -0.2);
    this.quiver.rotation.set(-0.12, 0, 0.38);
    root.add(this.quiver);
    this.nocked.visible = false;
    scene.add(this.bow.group, this.nocked);
    this.bones = { head: root.getObjectByName('Head'), hand: root.getObjectByName('hand_l') };
  }

  /** Where an arrow loosed now starts: just ahead of the bow hand, along the aim. */
  muzzle(): Vector3 {
    return this.targets.handL!.clone().addScaledVector(aimDir, MUZZLE);
  }

  /** Points the draw pose along `aim` (unit vector from the archer toward the target) at `progress` 0..1. */
  draw(aim: Vector3, progress: number): void {
    const head = this.bones.head?.getWorldPosition(anchor);
    if (!head) return;
    aimDir.copy(aim);
    side.set(-aim.z, 0, aim.x).normalize();
    anchor.addScaledVector(UP, -ANCHOR_DROP).addScaledVector(side, -ANCHOR_SIDE);
    const bowHand = this.targets.handL!.copy(anchor).addScaledVector(aimDir, BOW_REACH);
    const eased = progress * progress * (3 - 2 * progress);
    restNock.copy(bowHand).addScaledVector(aimDir, STRING_REST);
    const nock = this.targets.handR!.copy(restNock).lerp(anchor, eased);
    this.character.setLimbTargets(this.targets);
    this.orientBow(bowHand, aimDir);
    this.bow.pull(nockLocal.copy(nock).sub(bowHand).applyQuaternion(inverse.copy(this.bow.group.quaternion).invert()));
    this.nocked.visible = this.shown && !this.fallen;
    this.nocked.position.copy(nock).addScaledVector(aimDir, ARROW_LENGTH / 2 - 0.04);
    this.nocked.quaternion.copy(this.bow.group.quaternion);
  }

  /** Lowers the bow to the hand: call after the character has been animated this frame. */
  carry(facing: number): void {
    this.character.setLimbTargets(null);
    this.nocked.visible = false;
    if (this.fallen) return;
    const hand = this.bones.hand?.getWorldPosition(this.bow.group.position);
    if (!hand) return;
    this.bow.group.quaternion.setFromAxisAngle(UP, facing).multiply(tilt.setFromAxisAngle(RIGHT_AXIS, -CARRY_TILT));
    this.bow.pull(nockLocal.set(0, 0, STRING_REST));
  }

  /** Lays the bow on the ground beside a fallen archer. */
  drop(at: Vector3, facing: number): void {
    this.fallen = true;
    this.nocked.visible = false;
    this.character.setLimbTargets(null);
    this.bow.group.position.set(at.x + Math.cos(facing) * 0.5, at.y + 0.04, at.z - Math.sin(facing) * 0.5);
    this.bow.group.quaternion.setFromAxisAngle(UP, facing).multiply(tilt.setFromAxisAngle(RIGHT_AXIS, Math.PI / 2));
    this.bow.pull(nockLocal.set(0, 0, STRING_REST));
  }

  /** Picks the bow up again (a restart). */
  restore(): void {
    this.fallen = false;
  }

  setShown(shown: boolean): void {
    this.shown = shown;
    this.bow.group.visible = shown;
    if (!shown) this.nocked.visible = false;
  }

  /** Bow facing along `forward`, limbs upright with a slight cant. */
  private orientBow(at: Vector3, forward: Vector3): void {
    this.bow.group.position.copy(at);
    bowUp.copy(UP).addScaledVector(forward, -forward.y).normalize();
    bowRight.crossVectors(bowUp, forward).normalize();
    matrix.makeBasis(bowRight, bowTop.crossVectors(forward, bowRight), forward);
    this.bow.group.quaternion.setFromRotationMatrix(matrix);
  }
}
