import { Bone, BufferGeometry, Float32BufferAttribute, Group, Matrix4, Skeleton, SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { enter, rests } from './onStage';

function person(): { root: Group; far: SkinnedMesh; bone: Bone; where: () => number } {
  const root = new Group();
  const bone = new Bone();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  const far = new SkinnedMesh(geometry);
  root.add(bone, far);
  root.updateMatrixWorld(true);
  far.bind(new Skeleton([bone]), new Matrix4());
  enter(root, [], far);
  far.skeleton.update();
  return { root, far, bone, where: () => far.skeleton.boneMatrices[12] };
}

describe('someone on stage', () => {
  it('has his bones worked out for the graphics card once he was placed', () => {
    const { root, far, where } = person();
    root.position.x = 3;
    root.updateMatrixWorld();
    far.skeleton.update();
    expect(where()).toBe(3);
  });

  it('has none of that done again while he stays as he is', () => {
    const { far, bone, where } = person();
    bone.matrixWorld.makeTranslation(5, 0, 0); // nobody said he moved
    far.skeleton.update();
    expect(where()).toBe(0);
  });

  it('is never left standing before the first frame has shown how far off he is', () => {
    expect(rests(person().root)).toBe(false);
  });
});
