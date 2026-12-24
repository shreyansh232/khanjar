// Reads a person's rig the way a camera operator reads an actor: where the face is, which way it points, what of
// the body could block a view, and turns the head toward whoever is being listened to.
import { Matrix4, Quaternion, Vector3, type Object3D, type SkinnedMesh } from 'three';

export interface Face {
  /** Middle of the face, world space. */
  readonly at: Vector3;
  /** The way the face looks. */
  readonly dir: Vector3;
  /** Toward the crown. */
  readonly up: Vector3;
}

/** A limb or trunk as a thick line, for "is he standing in the way". */
export interface Limb { readonly a: Vector3; readonly b: Vector3; readonly radius: number; readonly head: boolean }

/**
 * From the head joint to the middle of the face, in a standing man facing +Z, m. Measured on the twelve people of the
 * wardrobe, who agree to within a centimetre: the tip of the nose is 0.02 up and 0.12 ahead, the turban begins at 0.075.
 */
const TO_FACE = new Vector3(0, 0.02, 0.1);
const LIMBS: readonly (readonly [from: string, to: string, radius: number])[] = [
  ['upperarm_l', 'lowerarm_l', 0.07], ['lowerarm_l', 'hand_l', 0.06],
  ['upperarm_r', 'lowerarm_r', 0.07], ['lowerarm_r', 'hand_r', 0.06],
  ['thigh_l', 'calf_l', 0.1], ['calf_l', 'foot_l', 0.09], ['thigh_r', 'calf_r', 0.1], ['calf_r', 'foot_r', 0.09],
];
/** The trunk is this thick, clothes and all, and ends this far below the base of the neck: it reaches the chin and no higher, m. */
const TRUNK_RADIUS = 0.17;
const COLLAR = 0.07;
const HEAD_RADIUS = 0.12;
/** A wound pagri: this wide, sitting this far above the middle of the head. It hides a face from anyone above it. */
const PAGRI_RADIUS = 0.135;
const PAGRI_HEIGHT = 0.13;
/** A head turns at most this far from where the body points it, rad. */
const MAX_TURN = 0.95;
/** How quickly the gaze moves, 1/s. */
const GAZE_RATE = 4.5;
/** A man on his back who can still speak holds his head this far up off the floor, rad. */
const HEAD_UP = 0.4;

export class Performer {
  private readonly head: Object3D | undefined;
  private readonly neck: Object3D | undefined;
  /** The face's rest position, direction and up, in the head bone's own frame. */
  private readonly restAt = new Vector3();
  private readonly restDir = new Vector3(0, 0, 1);
  private readonly restUp = new Vector3(0, 1, 0);
  /** Current head turn, eased from look to look. */
  private readonly gaze = new Quaternion();
  /** What the animation had the neck and head at before the last turn. */
  private readonly untouched = [new Quaternion(), new Quaternion()] as const;
  private turned = false;

  constructor(readonly root: Object3D) {
    this.head = root.getObjectByName('Head');
    this.neck = root.getObjectByName('neck_01');
    this.readRestPose();
  }

  face(): Face {
    this.root.updateMatrixWorld(true);
    if (!this.head) {
      const at = this.root.getWorldPosition(new Vector3()).add(new Vector3(0, 1.6, 0));
      return { at, dir: new Vector3(0, 0, 1).applyQuaternion(this.root.quaternion), up: new Vector3(0, 1, 0) };
    }
    const m = this.head.matrixWorld;
    return {
      at: this.restAt.clone().applyMatrix4(m),
      dir: this.restDir.clone().transformDirection(m),
      up: this.restUp.clone().transformDirection(m),
    };
  }

  limbs(): Limb[] {
    const joint = (name: string): Vector3 | null => this.root.getObjectByName(name)?.getWorldPosition(new Vector3()) ?? null;
    const out: Limb[] = [];
    const hips = joint('pelvis');
    const neck = joint('neck_01');
    if (hips && neck) out.push({ a: hips, b: neck.clone().addScaledVector(hips.clone().sub(neck).normalize(), COLLAR), radius: TRUNK_RADIUS, head: false });
    for (const [from, to, radius] of LIMBS) {
      const a = joint(from);
      const b = joint(to);
      if (a && b) out.push({ a, b, radius, head: false });
    }
    const { at, up, dir } = this.face();
    const middle = at.clone().addScaledVector(dir, -0.09);
    out.push({ a: middle.clone().addScaledVector(up, 0.06), b: middle.clone().addScaledVector(up, -0.06), radius: HEAD_RADIUS, head: true });
    const pagri = middle.clone().addScaledVector(up, PAGRI_HEIGHT);
    out.push({ a: pagri, b: pagri.clone().addScaledVector(up, 0.04), radius: PAGRI_RADIUS, head: false });
    return out;
  }

  /**
   * Undoes the last `lookAt`. Call before the animation advances: the mixer leaves a bone alone while its clip
   * holds still (a body that has fallen), so a turn left in place would add to itself every frame.
   */
  release(): void {
    if (!this.turned) return;
    this.neck!.quaternion.copy(this.untouched[0]);
    this.head!.quaternion.copy(this.untouched[1]);
    this.turned = false;
  }

  /**
   * Turns neck and head toward `point` (null: back to the pose), on top of this frame's animation; with `headUp` from
   * the raised head of a man lying on his back, however the fall left it.
   */
  lookAt(point: Vector3 | null, dt: number, headUp = false): void {
    const { head, neck } = this;
    if (!head || !neck) return;
    this.untouched[0].copy(neck.quaternion);
    this.untouched[1].copy(head.quaternion);
    this.turned = true;
    if (headUp) this.liftHead();
    const goal = new Quaternion();
    if (point) {
      const { at, dir } = this.face();
      const want = point.clone().sub(at).normalize();
      const angle = dir.angleTo(want);
      goal.setFromUnitVectors(dir, want);
      if (angle > MAX_TURN) goal.slerp(new Quaternion(), 1 - MAX_TURN / angle);
    }
    this.gaze.slerp(goal, dt > 0 ? 1 - Math.exp(-GAZE_RATE * dt) : 1);
    this.turnHead(this.gaze);
  }

  /** Crown in line with the body and off the floor, face to the sky and a little toward the feet. */
  private liftHead(): void {
    const hips = this.root.getObjectByName('pelvis');
    if (!hips || !this.neck) return;
    const { dir, up } = this.face();
    const along = this.neck.getWorldPosition(new Vector3()).sub(hips.getWorldPosition(new Vector3())).setY(0).normalize();
    const sky = new Vector3(0, 1, 0);
    const crown = along.clone().multiplyScalar(Math.cos(HEAD_UP)).addScaledVector(sky, Math.sin(HEAD_UP));
    const face = sky.multiplyScalar(Math.cos(HEAD_UP)).addScaledVector(along, -Math.sin(HEAD_UP));
    this.turnHead(attitude(face, crown).multiply(attitude(dir, up).invert()));
  }

  /** A turn in the world, half of it made by the neck. */
  private turnHead(turn: Quaternion): void {
    const half = new Quaternion().slerp(turn, 0.5);
    turnInWorld(this.neck!, half);
    turnInWorld(this.head!, half);
    this.root.updateMatrixWorld(true);
  }

  /** Works out where the face sits in the head bone's frame from the pose the mesh was bound in. */
  private readRestPose(): void {
    let mesh: SkinnedMesh | null = null;
    this.root.traverse((o) => { if (!mesh && (o as SkinnedMesh).isSkinnedMesh) mesh = o as SkinnedMesh; });
    const skinned = mesh as SkinnedMesh | null;
    const bone = skinned && this.head ? skinned.skeleton.bones.findIndex((b) => b.name === this.head!.name) : -1;
    if (!skinned || bone < 0) return;
    this.root.updateMatrixWorld(true);
    const meshInRoot = this.root.matrixWorld.clone().invert().multiply(skinned.matrixWorld);
    const toHead = skinned.skeleton.boneInverses[bone].clone().multiply(skinned.bindMatrix).multiply(meshInRoot.clone().invert());
    const joint = new Vector3().applyMatrix4(new Matrix4().copy(toHead).invert());
    this.restAt.copy(joint).add(TO_FACE).applyMatrix4(toHead);
    this.restDir.set(0, 0, 1).transformDirection(toHead);
    this.restUp.set(0, 1, 0).transformDirection(toHead);
  }
}

/** The rotation that takes a face looking along +Z, crown up, to this one. */
function attitude(dir: Vector3, up: Vector3): Quaternion {
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(up, dir).normalize(), up, dir));
}

/** Rotates a bone by a world-space rotation, whatever its parents are doing. */
function turnInWorld(bone: Object3D, turn: Quaternion): void {
  const parent = bone.parent!.getWorldQuaternion(new Quaternion());
  bone.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));
  bone.updateMatrixWorld(true);
}
