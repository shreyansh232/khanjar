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
    run(cloth, root, 180, () => { root.position.z += 4 / 60; });
    const moving = tip.getWorldPosition(new Vector3());
    expect(moving.z).toBeLessThan(root.position.z - 0.02);
    expect(moving.distanceTo(new Vector3(0, 1, root.position.z))).toBeCloseTo(0.5, 2);
    run(cloth, root, 240);
    expect(tip.getWorldPosition(moving).z).toBeCloseTo(root.position.z, 2);
  });

  it('swings out in a hard stop, but never up over the belt', () => {
    const { root, tip } = hip();
    const cloth = new HangingCloth(root);
    let highest = 0;
    run(cloth, root, 60, () => { root.position.z += 9 / 60; });
    run(cloth, root, 60, () => { highest = Math.max(highest, tip.getWorldPosition(new Vector3()).y); });
    expect(highest).toBeGreaterThan(0.505);
    expect(highest).toBeLessThan(0.75);
  });

  it('starts from rest after a teleport instead of whipping across', () => {
    const { root, tip } = hip();
    const cloth = new HangingCloth(root);
    run(cloth, root, 10);
    root.position.x = 50;
    run(cloth, root, 1);
    expect(tip.getWorldPosition(new Vector3()).x).toBeCloseTo(50, 2);
  });

  it('lays a skirt panel over a raised thigh instead of letting the knee through', () => {
    const { root, thigh } = skirted();
    const cloth = new HangingCloth(root);
    run(cloth, root, 30);
    run(cloth, root, 40, (i) => { thigh.rotation.x = (-Math.min(1, i / 20) * Math.PI) / 2.2; });
    const knee = root.getObjectByName('calf_l')!.getWorldPosition(new Vector3());
    const [top, tip] = ['skirt0_0', 'skirt0_1'].map((n) => root.getObjectByName(n)!.getWorldPosition(new Vector3()));
    // At the knee's distance out, the cloth is above the thigh.
    const share = (knee.z * 0.8 - top.z) / (tip.z - top.z);
    expect(tip.z).toBeGreaterThan(knee.z * 0.8);
    expect(top.y + (tip.y - top.y) * share).toBeGreaterThan(0.95 + (knee.y - 0.95) * 0.8);
  });

  it('leaves the panel behind hanging when the leg is lifted forward', () => {
    const { root, thigh } = skirted(-1);
    const cloth = new HangingCloth(root);
    run(cloth, root, 80, (i) => { thigh.rotation.x = (-Math.min(1, i / 20) * Math.PI) / 2.2; });
    const tip = root.getObjectByName('skirt0_1')!.getWorldPosition(new Vector3());
    expect(tip.z).toBeLessThan(0);
    expect(tip.y).toBeLessThan(0.6);
  });

  it('sinks to the ground on a man who lies, and not into it', () => {
    const { root } = skirted();
    const neck = new Bone();
    neck.name = 'neck_01';
    neck.position.y = 0.5;
    const pelvis = root.getObjectByName('pelvis')!;
    pelvis.add(neck);
    root.getObjectByName('thigh_l')!.removeFromParent();
    const cloth = new HangingCloth(root);
    run(cloth, root, 30);
    pelvis.position.y = 0.12;
    pelvis.rotation.x = -Math.PI / 2; // on his back: the front of the skirt is now its upper side
    run(cloth, root, 180);
    const tip = root.getObjectByName('skirt0_1')!.getWorldPosition(new Vector3());
    expect(tip.y).toBeLessThan(0.05);
    expect(tip.y).toBeGreaterThan(0);
  });

  it('is on the ground at once when he is laid down between two frames', () => {
    const { root } = skirted();
    const pelvis = root.getObjectByName('pelvis')!;
    const neck = new Bone();
    neck.name = 'neck_01';
    neck.position.y = 0.5;
    pelvis.add(neck);
    root.getObjectByName('thigh_l')!.removeFromParent();
    const cloth = new HangingCloth(root);
    pelvis.position.y = 0.12;
    pelvis.rotation.x = Math.PI / 2; // on his face
    run(cloth, root, 60);
    pelvis.rotation.set(-Math.PI / 2, 0, Math.PI); // on his back, head and feet as before
    run(cloth, root, 1);
    expect(root.getObjectByName('skirt0_1')!.getWorldPosition(new Vector3()).y).toBeLessThan(0.05);
  });

  it('holds the panels of a skirt together on a man who falls, or it would be torn into strips', () => {
    const { root, tips, lay } = roundSkirt();
    const apart = (): number => Math.max(...tips.map((tip, i) => tip.getWorldPosition(new Vector3()).distanceTo(tips[(i + 1) % tips.length].getWorldPosition(new Vector3()))));
    const cloth = new HangingCloth(root);
    run(cloth, root, 30);
    const cut = apart();
    let widest = 0;
    run(cloth, root, 120, (i) => { lay(Math.min(1, i / 30)); if (i > 30) widest = Math.max(widest, apart()); });
    expect(widest / cut).toBeLessThan(2); // about 3 if every panel falls for itself
  });

  it('comes to rest on a man who lies still, and stirs again when he is moved', () => {
    const { root, tips, lay } = roundSkirt();
    const cloth = new HangingCloth(root);
    lay(1);
    run(cloth, root, 150);
    const turns = (): number[] => tips.flatMap((tip) => tip.parent!.quaternion.toArray());
    const before = turns();
    run(cloth, root, 30);
    expect(turns()).toEqual(before);
    run(cloth, root, 10, () => { root.position.x += 0.03; });
    expect(turns()).not.toEqual(before);
  });
});

/** Hips, neck and two legs with a skirt of eight panels round them; `lay` tips him onto his back, 0 upright, 1 flat, and his legs fall apart. */
function roundSkirt(): { root: Group; tips: Bone[]; lay: (share: number) => void } {
  const root = new Group();
  const add = (name: string, at: [number, number, number], parent: Bone | Group): Bone => {
    const bone = new Bone();
    bone.name = name;
    bone.position.set(...at);
    parent.add(bone);
    return bone;
  };
  const pelvis = add('pelvis', [0, 1, 0], root);
  add('neck_01', [0, 0.5, 0], pelvis);
  const tips = Array.from({ length: 8 }, (_, i) => {
    const [x, z] = [Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)];
    return add(`skirt${i}_1`, [0.2 * x, -0.6, 0.2 * z], add(`skirt${i}_0`, [0.12 * x, 0, 0.12 * z], pelvis));
  });
  const legs = [1, -1].map((side) => {
    const [thigh, calf, foot] = ['thigh', 'calf', 'foot'].map((part) => `${part}_${side > 0 ? 'l' : 'r'}`);
    const hip = add(thigh, [0.09 * side, -0.05, 0], pelvis);
    add(foot, [0, -0.42, 0], add(calf, [0, -0.45, 0], hip));
    return { hip, side };
  });
  const lay = (share: number): void => {
    pelvis.position.y = 1 - 0.88 * share;
    pelvis.rotation.x = (-Math.PI / 2) * share;
    for (const { hip, side } of legs) hip.rotation.z = 0.7 * side * share;
  };
  return { root, tips, lay };
}

/** A hip with one skirt panel, in front or behind, and one leg under it. */
function skirted(facing: 1 | -1 = 1): { root: Group; thigh: Bone } {
  const bone = (name: string, x: number, y: number, z: number, parent: Bone | Group): Bone => {
    const b = new Bone();
    b.name = name;
    b.position.set(x, y, z);
    parent.add(b);
    return b;
  };
  const root = new Group();
  const pelvis = bone('pelvis', 0, 1, 0, root);
  bone('skirt0_1', 0, -0.55, 0.12 * facing, bone('skirt0_0', 0, 0.02, 0.1 * facing, pelvis));
  const thigh = bone('thigh_l', 0, -0.05, 0, pelvis);
  bone('foot_l', 0, -0.42, 0, bone('calf_l', 0, -0.45, 0, thigh));
  return { root, thigh };
}
