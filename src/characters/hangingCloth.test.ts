import { Bone, Group, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { HangingCloth } from './hangingCloth';

/** A hip with one sash end hanging 0.5 m straight down from it. */
function hip(): { root: Group; tip: Bone } {
  const root = new Group();
  const pelvis = new Bone();
  pelvis.name = 'pelvis';
  pelvis.position.y = 1;
  const top = new Bone();
  top.name = 'sash0_0';
  const tip = new Bone();
  tip.name = 'sash0_1';
  tip.position.set(0, -0.5, 0);
  root.add(pelvis.add(top.add(tip)));
  return { root, tip };
}

function run(cloth: HangingCloth, root: Group, frames: number, move: (i: number) => void = () => {}): void {
  for (let i = 0; i < frames; i++) {
    move(i);
    root.updateMatrixWorld(true);
    cloth.update(1 / 60);
  }
}

describe('HangingCloth', () => {
  it('hangs straight down at rest and keeps its length', () => {
    const { root, tip } = hip();
    run(new HangingCloth(root), root, 120);
    const at = tip.getWorldPosition(new Vector3());
    expect(at.x).toBeCloseTo(0, 3);
    expect(at.y).toBeCloseTo(0.5, 3);
  });

  it('trails behind a body on the move, then settles again', () => {
    const { root, tip } = hip();
    const cloth = new HangingCloth(root);
    run(cloth, root, 40, () => { root.position.z += 4 / 60; });
    const moving = tip.getWorldPosition(new Vector3());
    expect(moving.z).toBeLessThan(root.position.z - 0.02);
    expect(moving.distanceTo(new Vector3(0, 1, root.position.z))).toBeCloseTo(0.5, 2);
    run(cloth, root, 240);
    expect(tip.getWorldPosition(moving).z).toBeCloseTo(root.position.z, 2);
  });

  it('starts from rest after a teleport instead of whipping across', () => {
    const { root, tip } = hip();
    const cloth = new HangingCloth(root);
    run(cloth, root, 10);
    root.position.x = 50;
    run(cloth, root, 1);
    expect(tip.getWorldPosition(new Vector3()).x).toBeCloseTo(50, 2);
  });
});
