import { BoxGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { CollisionWorld } from '../core/collision';
import { Operator, SIZE } from './operator';
import { Performer } from './performer';

const NOTHING_SOLID = { colliders: [], groundAt: () => 0, lineOfSight: () => true } as unknown as CollisionWorld;

/** Somebody without bones: his face is 1.6 m over his feet and looks along +Z. */
function person(x: number): Performer {
  const root = new Group();
  root.position.set(x, 0, 0);
  return new Performer(root);
}

/** One man in the open and one inside a crate with its lid on, before a lens that stands where play left it. */
function set(): { operator: Operator; lens: PerspectiveCamera } {
  const crate = new Mesh(new BoxGeometry(0.7, 1.9, 0.7).translate(8, 0.95, 0), new MeshBasicMaterial({ side: DoubleSide }));
  const lens = new PerspectiveCamera(60, 16 / 9);
  lens.position.set(3, 2, -5);
  lens.lookAt(4, 1, 0);
  lens.updateMatrixWorld();
  const cast = new Map([['seen', person(0)], ['hidden', person(8)]]);
  return { operator: new Operator(new Scene().add(crate), NOTHING_SOLID, lens, () => cast), lens };
}

describe('Operator', () => {
  it('goes to whoever can be seen', () => {
    const { operator, lens } = set();
    const [{ pos }] = operator.single('seen', { size: SIZE.close, seconds: 3 });
    expect(new Vector3(...pos).distanceTo(lens.position)).toBeGreaterThan(1);
    expect(new Vector3(...pos).distanceTo(new Vector3(0, 1.6, 0))).toBeLessThan(3);
  });

  it('holds the picture it has where somebody can be seen from nowhere', () => {
    const { operator, lens } = set();
    for (const { pos, look, fov } of operator.single('hidden', { size: SIZE.close, seconds: 3 })) {
      expect(new Vector3(...pos).distanceTo(lens.position)).toBeLessThan(1e-9);
      expect(new Vector3(...look).sub(lens.position).angleTo(lens.getWorldDirection(new Vector3()))).toBeLessThan(1e-6);
      expect(fov).toBe(60);
    }
    expect(operator.framing().map((face) => face.id)).toEqual(['hidden']);
  });
});
