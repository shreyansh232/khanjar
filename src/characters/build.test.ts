import { BoxGeometry, Bone, BufferAttribute, Object3D, Skeleton as Bones, SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { buildOf } from './build';
import { BONES, Pose, Skeleton } from './motion/pose';

interface Legs { thigh: number; calf: number; ankle: number }

/** A one-legged skeleton at rest, Z up inside as the clips are, with a flat shoe reaching from the ankle to the floor. */
function rig({ thigh, calf, ankle }: Legs): Object3D {
  const root = new Object3D();
  const [base, pelvis, hip, knee, foot] = ['root', 'pelvis', 'thigh_l', 'calf_l', 'foot_l'].map((name) => {
    const bone = new Bone();
    bone.name = name;
    return bone;
  });
  base.rotation.x = -Math.PI / 2;
  pelvis.position.z = ankle + calf + thigh;
  knee.position.z = -thigh;
  foot.position.z = -calf;
  root.add(base.add(pelvis.add(hip.add(knee.add(foot)))));
  const shoe = new BoxGeometry(0.1, ankle, 0.25).translate(0, ankle / 2, 0);
  const count = shoe.attributes.position.count;
  shoe.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(count * 4), 4));
  shoe.setAttribute('skinWeight', new BufferAttribute(new Float32Array(count * 4).map((_, i) => (i % 4 ? 0 : 1)), 4));
  root.updateMatrixWorld(true);
  const mesh = new SkinnedMesh(shoe);
  root.add(mesh);
  mesh.bind(new Bones([foot]));
  return root;
}

/** The clip skeleton's pose with both leg joints bent so that the foot stays level: a crouch of `bend` rad. */
function crouch(legs: Legs, bend: number): Pose {
  const pose = new Pose();
  pose.pelvis[2] = legs.ankle + (legs.thigh + legs.calf) * Math.cos(bend);
  const turn = (name: string, angle: number): void => pose.rotations.set([Math.sin(angle / 2), 0, 0, Math.cos(angle / 2)], BONES.indexOf(name) * 4);
  turn('thigh_l', -bend);
  turn('calf_l', 2 * bend);
  turn('foot_l', -bend);
  return pose;
}

const CLIP_LEGS = { thigh: 0.4, calf: 0.43, ankle: 0.1 };
const heightOf = (root: Object3D, bone: string): number => {
  root.updateMatrixWorld(true);
  return root.getObjectByName(bone)!.getWorldPosition(new Vector3()).y;
};

describe('build', () => {
  it('stands a body of any leg length on its own shoes, however deep the clip crouches', () => {
    const own = { thigh: 0.5, calf: 0.52, ankle: 0.07 };
    const build = buildOf(rig(own), rig(CLIP_LEGS), crouch(CLIP_LEGS, 0));
    const body = rig(own);
    for (const bend of [0, 0.6, 1.1]) {
      new Skeleton(body, build).apply(crouch(CLIP_LEGS, bend));
      expect(heightOf(body, 'foot_l')).toBeCloseTo(own.ankle, 2);
    }
  });

  it('measures the stride as drawn and the hips in the rig\'s own units, also on a broad man', () => {
    const drawn = rig(CLIP_LEGS);
    drawn.scale.setScalar(1.1);
    const broad = new Object3D().add(drawn);
    broad.scale.set(1.2, 1, 1.2);
    const build = buildOf(broad, rig(CLIP_LEGS), crouch(CLIP_LEGS, 0));
    expect(build.stature).toBeCloseTo(1.1, 5);
    expect(build.legRatio).toBeCloseTo(1, 5);
    expect(build.raise).toBeCloseTo(0, 5);
  });
});
