import {
  BatchedMesh, BoxGeometry, BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { InSteps } from '../world/agra/inSteps';
import { letGoOfAll } from '../world/lean';
import type { Face } from './performer';
import { pickSingle, pickTwo, type Surroundings } from './picker';
import { crosses, spaceAround, spaceOf } from './space';

/** The same numbers every time. */
function dice(seed: number): (least: number, most: number) => number {
  let at = seed;
  return (least, most) => {
    at = (at * 16807) % 2147483647;
    return least + (at / 2147483647) * (most - least);
  };
}

/** Triangles far from the origin, as in the city: chips, long slabs, flat ones along the axes, and some of no size. */
function litter(count: number, roll: ReturnType<typeof dice>): number[] {
  return Array.from({ length: count }, (_, i) => {
    const at = [roll(-158, -146), roll(0, 6), roll(8, 20)];
    const size = i % 40 === 0 ? 9 : i % 7 === 0 ? 1.5 : 0.15;
    const corners = [0, 1, 2].map(() => at.map((middle) => middle + roll(-size, size)));
    if (i % 3 === 0) for (const corner of corners) corner[i % 9 / 3] = Math.round(at[i % 9 / 3]);
    if (i % 50 === 0) corners[2] = corners[1];
    return corners.flat();
  }).flat();
}

const plain = (soup: Float32Array, a: Vector3, b: Vector3): boolean => {
  for (let i = 0; i < soup.length; i += 9) if (crosses(soup, i, a, b)) return false;
  return true;
};

describe('a space', () => {
  it('answers every line as a look at each triangle would', () => {
    const roll = dice(11);
    const soup = new Float32Array(litter(1500, roll));
    const space = spaceOf(soup, []);
    const spot = (): Vector3 => new Vector3(roll(-159, -145), roll(-1, 7), roll(7, 21));
    let blocked = 0;
    for (let i = 0; i < 6000; i++) {
      const a = spot();
      const b = i % 3 === 0 ? spot() : a.clone().add(new Vector3(roll(-1, 1), roll(-1, 1), roll(-1, 1)));
      // Along an axis, in the plane of a flat triangle, from the corner of one, and of no length.
      if (i % 5 === 0) b.copy(a).setComponent(i % 3, a.getComponent(i % 3) + roll(-8, 8));
      if (i % 11 === 0) a.setY(Math.round(a.y)) && b.setY(a.y);
      if (i % 13 === 0) a.fromArray(soup, (i % 1500) * 9);
      if (i % 101 === 0) b.copy(a);
      const clear = plain(soup, a, b);
      if (!clear) blocked++;
      expect(space.clear(a, b), `line ${i}`).toBe(clear);
    }
    expect(blocked).toBeGreaterThan(1000);
    expect(blocked).toBeLessThan(5000);
  });

  it('is open where nothing is drawn', () => {
    expect(spaceOf(new Float32Array(), []).clear(new Vector3(), new Vector3(1, 1, 1))).toBe(true);
  });

  it('reads what is drawn near, wherever its mesh stands and however it is turned, and nothing else', () => {
    const scene = new Group();
    const wall = new BoxGeometry(2, 2, 0.1);
    const turned = new Mesh(wall, new MeshBasicMaterial());
    turned.position.set(-150, 1, 12);
    turned.rotation.set(0.2, Math.PI / 2, 0.1);
    turned.scale.setScalar(0.5);
    const many = new InstancedMesh(wall, new MeshBasicMaterial(), 2);
    many.setMatrixAt(0, new Matrix4().makeTranslation(-150, 1, 14));
    many.setMatrixAt(1, new Matrix4().makeTranslation(-150, 1, 40));
    const flat = new Mesh(new BufferGeometry().setAttribute('position', new Float32BufferAttribute([4, 0, -1, 6, 0, -1, 5, 0, 1], 3)), new MeshBasicMaterial());
    flat.position.set(-152, 1, 12);
    flat.scale.y = 0;
    scene.add(turned, many, flat);
    scene.updateMatrixWorld(true);
    const { clear } = spaceAround(scene, [], new Vector3(-150, 1, 12), 6.5);
    expect(clear(new Vector3(-151, 1, 12), new Vector3(-149, 1, 12))).toBe(false);
    expect(clear(new Vector3(-150, 1, 13), new Vector3(-150, 1, 15))).toBe(false);
    expect(clear(new Vector3(-147, 0, 12), new Vector3(-147, 2, 12))).toBe(false);
    expect(clear(new Vector3(-150, 1, 39), new Vector3(-150, 1, 41))).toBe(true);
    expect(clear(new Vector3(-149, 1, 11), new Vector3(-149, 1, 15.5))).toBe(false);
    expect(clear(new Vector3(-148.5, 1, 11), new Vector3(-148.5, 1, 15.5))).toBe(true);
  });

  it('gives up on two people nobody can see for the price of a few plain lines', () => {
    const triangles = 20_000;
    const walls = new BoxGeometry(1.6, 3, 2.6).translate(-152, 1.5, 14).toNonIndexed().getAttribute('position').array;
    const space = spaceOf(new Float32Array([...litter(triangles, dice(5)), ...walls]), []);
    let lines = 0;
    const counted = { ...space, clear: (a: Vector3, b: Vector3) => { lines++; return space.clear(a, b); } };
    const face = (z: number, ahead: number): Face => ({ at: new Vector3(-152, 1.6, z), dir: new Vector3(0, 0, ahead), up: new Vector3(0, 1, 0) });
    const [one, other] = [face(13.4, 1), face(14.6, -1)];
    const around: Surroundings = { space: counted, people: new Map(), floor: 0, aspect: 16 / 9 };
    expect(pickTwo({ subjects: [one, other], size: 0.13 }, around).score).toBe(0);
    expect(pickSingle({ subject: one, size: 0.3 }, around).score).toBe(0);
    // Each of the 2 x 2,880 places is looked from once, along five lines, though it is tried for two sizes of lens.
    expect(lines).toBeLessThanOrEqual(2 * 2880 * 5);
    expect(space.looked).toBeLessThan(triangles * 20);
  });
});

describe('what a scene reads of the town around it', () => {
  const material = new MeshStandardMaterial();
  const wall = (x: number, width: number): Mesh => new Mesh(new BoxGeometry(width, 4, 4).translate(x, 2, 0), material);
  const [a, b] = [new Vector3(0, 1, 0), new Vector3(4, 1, 0)];

  it('goes by the full shapes, though the lens is far off and the plain ones are only on the graphics card', () => {
    const [full, plain] = [wall(2, 0.5), wall(2, 0.4)];
    letGoOfAll(plain.geometry);
    for (const numbers of [...Object.values(plain.geometry.attributes), plain.geometry.index!]) (numbers as { onUploadCallback?: () => void }).onUploadCallback?.();
    const town = new InSteps([{ at: new Vector3(), from: [0, 20], shown: [[full], [plain]] }], 'town');
    const camera = new PerspectiveCamera();
    camera.position.set(500, 0, 0);
    camera.updateMatrixWorld();
    town.update(camera);
    expect(town.children).toEqual([plain]);
    expect(spaceAround(new Group().add(town), [], a, 6).clear(a, b)).toBe(false);
  });

  it('is not misled by batches, whose shapes are stored in the middle of the map', () => {
    const box = new BoxGeometry(0.5, 4, 4).translate(2, 2, 0);
    const batch = new BatchedMesh(1, 24, 36, material);
    batch.addInstance(batch.addGeometry(box));
    expect(spaceAround(new Group().add(batch), [], a, 6).clear(a, b)).toBe(true);
  });
});
