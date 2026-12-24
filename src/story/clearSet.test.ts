import { Bone, Group, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { ClearSet } from './clearSet';

function person(x: number): Group {
  const root = new Group();
  root.add(Object.assign(new Bone(), { name: 'pelvis' }));
  root.position.x = x;
  return root;
}

describe('ClearSet', () => {
  const near = person(1);
  const far = person(20);
  const actor = person(0);
  const scene = new Scene().add(near, far, actor);
  const set = new ClearSet();

  it('hides whoever is near, but not the actors, and puts him back', () => {
    set.open(scene, [actor]);
    set.update([0, 0, 0], 5);
    expect([near.visible, far.visible, actor.visible]).toEqual([false, true, true]);
    near.position.x = 9; // walked away
    set.update([0, 0, 0], 5);
    expect(near.visible).toBe(true);
    near.position.x = 1;
    set.update([0, 0, 0], 5);
    set.close();
    expect(near.visible).toBe(true);
  });

  it('lets the crowd call nobody into the picture, and leaves nobody standing whom it has sent home', () => {
    near.visible = false;
    set.open(scene, [actor]);
    set.update([0, 0, 0], Infinity);
    near.visible = true;
    far.visible = false;
    expect(near.visible).toBe(false);
    set.close();
    expect([near.visible, far.visible]).toEqual([true, false]);
  });

  it('also hides somebody who joins the city while the scene plays', () => {
    set.open(scene, [actor]);
    const late = person(2);
    scene.add(late);
    set.update([0, 0, 0], 5);
    expect(late.visible).toBe(false);
    set.close();
    expect(late.visible).toBe(true);
  });
});
