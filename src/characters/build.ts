// How a body compares with the skeleton the clips were made on, so that a clip's crouch, stride and stance reach the
// ground on legs of any length and in any shoes.
import { type Object3D, type SkinnedMesh, Vector3 } from 'three';
import { type Pose, Skeleton } from './motion/pose';

export interface Build {
  /** Its legs, hip to ankle, over the clip skeleton's, in the rig's own units. */
  legRatio: number;
  /** What the hips stand higher than the clip's scaled by `legRatio`: its hip joints, ankles and soles sit elsewhere. Same units. */
  raise: number;
  /** Its legs over the clip skeleton's as drawn in the world (scales the stride). */
  stature: number;
  /** Where its soles are at rest against its own origin, m: a tailor may leave them a little under the floor. */
  sole: number;
}

const AT = new Vector3();
const FOOT = /^(foot|ball)_/;

/** `root` is the body as drawn and `clipRig` the clips' skeleton, both at rest; it is left in the pose `standing`. */
export function buildOf(root: Object3D, clipRig: Object3D, standing: Pose): Build {
  const stature = legOf(root) / legOf(clipRig);
  const scale = heightScale(root);
  const legRatio = stature / scale;
  const sole = lowest(root);
  new Skeleton(root, { legRatio, raise: 0 }).apply(standing);
  return { legRatio, raise: -lowest(root) / scale, stature, sole };
}

/** Metres in the world per unit of the clips' upward axis, Z in the pelvis's parent (across, broad men are stretched). */
export function heightScale(root: Object3D): number {
  return bone(root, 'pelvis').parent!.getWorldScale(AT).z;
}

/** Hip joint to ankle, m, standing straight. */
function legOf(root: Object3D): number {
  root.updateMatrixWorld(true);
  return bone(root, 'thigh_l').getWorldPosition(AT).y - bone(root, 'foot_l').getWorldPosition(AT).y;
}

/** How low its feet reach against its origin, m. */
function lowest(root: Object3D): number {
  let low = Infinity;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const mesh = o as SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    mesh.skeleton.update();
    const foot = mesh.skeleton.bones.map((b) => FOOT.test(b.name));
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      // Skirts and coats may hang lower than the shoes: only what moves with a foot counts.
      if (!foot[skinIndex.getX(i)] || skinWeight.getX(i) < 0.5) continue;
      low = Math.min(low, mesh.getVertexPosition(i, AT).applyMatrix4(mesh.matrixWorld).y);
    }
  });
  if (low === Infinity) throw new Error('rig has no feet');
  return low - root.getWorldPosition(AT).y;
}

function bone(root: Object3D, name: string): Object3D {
  const found = root.getObjectByName(name);
  if (!found) throw new Error(`rig has no ${name}`);
  return found;
}
