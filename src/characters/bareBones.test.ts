import { Bone, Group, Mesh, Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { hideBareBones } from './bareBones';

function person(): { root: Group; body: Mesh; bones: Record<string, Bone> } {
  const root = new Group();
  const armature = new Object3D();
  const bones = Object.fromEntries(['pelvis', 'spine', 'hand', 'finger', 'foot'].map((name) => [name, new Bone()]));
  const body = new Mesh();
  root.add(armature);
  armature.add(body, bones.pelvis);
  bones.pelvis.add(bones.spine, bones.foot);
  bones.spine.add(bones.hand);
  bones.hand.add(bones.finger);
  return { root, body, bones };
}

/** What a renderer would come across. */
function met(root: Object3D): Object3D[] {
  const out: Object3D[] = [];
  root.traverseVisible((o) => out.push(o));
  return out;
}

describe('hideBareBones', () => {
  it('leaves the body to be drawn and nothing of the skeleton to be searched', () => {
    const { root, body, bones } = person();
    hideBareBones(root);
    expect(met(root)).toContain(body);
    for (const bone of Object.values(bones)) expect(met(root)).not.toContain(bone);
  });

  it('keeps the way open to what a bone carries, and to nothing beside it', () => {
    const { root, bones } = person();
    const sword = new Mesh();
    bones.hand.add(sword);
    hideBareBones(root);
    expect(met(root)).toContain(sword);
    expect(met(root)).not.toContain(bones.finger);
    expect(met(root)).not.toContain(bones.foot);
  });

  it('opens the way when something is put on a bone later', () => {
    const { root, bones } = person();
    hideBareBones(root);
    const arrow = new Mesh();
    bones.spine.add(arrow);
    expect(met(root)).toContain(arrow);
    expect(met(root)).not.toContain(bones.hand);
  });
});
