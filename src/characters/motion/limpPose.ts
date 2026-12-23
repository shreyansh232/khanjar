// Puts a skeleton onto the points of a limp body: the hips and the chest turn as blocks, the spine bends between them,
// and each limb swings from the turn of the one it hangs on, so nothing twists on its own.
import { Matrix4, Object3D, Quaternion, Vector3 } from 'three';

type PointOf = (name: string) => Vector3;

/** The two blocks of the trunk: [below, above, left, right] points that say how each one is turned. */
const HIPS = ['pelvis', 'spine_03', 'thigh_l', 'thigh_r'] as const;
const CHEST = ['pelvis', 'neck_01', 'upperarm_l', 'upperarm_r'] as const;
/** Bones between the two blocks, and how far each has turned from the hips to the chest. */
const SPINE = [['spine_01', 0.35], ['spine_02', 0.7], ['spine_03', 1]] as const;
/** Bones that swing: [bone, the point it aims at, the bone it hangs on]. Parents first. */
const SWINGS = [
  ['neck_01', 'Head', 'spine_03'], ['Head', 'crown', 'neck_01'],
  ...['l', 'r'].flatMap((s) => [
    [`upperarm_${s}`, `lowerarm_${s}`, 'spine_03'], [`lowerarm_${s}`, `hand_${s}`, `upperarm_${s}`],
    [`thigh_${s}`, `calf_${s}`, 'pelvis'], [`calf_${s}`, `foot_${s}`, `thigh_${s}`],
  ] as const),
] as ReadonlyArray<readonly [string, string, string]>;

const UP = new Vector3();
const LEFT = new Vector3();
const AHEAD = new Vector3();
const BASIS = new Matrix4();
const NOW = new Quaternion();
const AIM = new Vector3();
const WAS = new Vector3();
const PLACE = new Vector3();

export class LimpPose {
  private readonly bones = new Map<string, Object3D>();
  /** Each bone's turn in the world when he went limp, and how far it has turned since. */
  private readonly start = new Map<string, Quaternion>();
  private readonly turned = new Map<string, Quaternion>();
  private readonly aims = new Map<string, Vector3>();
  private readonly hips: Quaternion;
  private readonly chest: Quaternion;

  constructor(root: Object3D, private readonly point: PointOf) {
    const names = ['pelvis', ...SPINE.map(([name]) => name), 'clavicle_l', 'clavicle_r', ...SWINGS.map(([name]) => name)];
    for (const name of names) {
      const bone = root.getObjectByName(name);
      if (!bone) continue;
      this.bones.set(name, bone);
      this.start.set(name, bone.getWorldQuaternion(new Quaternion()));
      this.turned.set(name, new Quaternion());
    }
    for (const [name, end] of SWINGS) this.aims.set(name, point(end).clone().sub(point(name)).normalize());
    this.hips = this.block(HIPS).clone().invert();
    this.chest = this.block(CHEST).clone().invert();
  }

  apply(): void {
    const { turned } = this;
    const hips = turned.get('pelvis')!.copy(this.block(HIPS)).multiply(this.hips);
    const chest = turned.get('spine_03')!.copy(this.block(CHEST)).multiply(this.chest);
    const pelvis = this.bones.get('pelvis')!;
    pelvis.parent!.updateWorldMatrix(true, false);
    this.turn('pelvis');
    pelvis.position.copy(pelvis.parent!.worldToLocal(PLACE.copy(this.point('pelvis'))));
    for (const [name, share] of SPINE) {
      if (share < 1) turned.get(name)!.slerpQuaternions(hips, chest, share);
      this.turn(name);
    }
    for (const side of ['clavicle_l', 'clavicle_r']) {
      turned.get(side)?.copy(chest);
      this.turn(side);
    }
    for (const [name, end, parent] of SWINGS) {
      const own = turned.get(name)!.copy(turned.get(parent)!);
      WAS.copy(this.aims.get(name)!).applyQuaternion(own);
      AIM.subVectors(this.point(end), this.point(name)).normalize();
      own.premultiply(NOW.setFromUnitVectors(WAS, AIM));
      this.turn(name);
    }
  }

  /** Gives a bone its turn in the world, through the turn its parent now has. */
  private turn(name: string): void {
    const bone = this.bones.get(name);
    if (!bone) return;
    const parent = bone.parent!;
    const above = this.start.get(parent.name);
    if (above) NOW.copy(this.turned.get(parent.name)!).multiply(above);
    else parent.getWorldQuaternion(NOW);
    bone.quaternion.copy(NOW.invert()).multiply(this.turned.get(name)!).multiply(this.start.get(name)!);
  }

  /** How a block of the trunk is turned now. */
  private block([below, above, left, right]: readonly [string, string, string, string]): Quaternion {
    UP.subVectors(this.point(above), this.point(below)).normalize();
    LEFT.subVectors(this.point(left), this.point(right));
    AHEAD.crossVectors(LEFT, UP).normalize();
    LEFT.crossVectors(UP, AHEAD);
    return NOW.setFromRotationMatrix(BASIS.makeBasis(LEFT, UP, AHEAD));
  }
}
