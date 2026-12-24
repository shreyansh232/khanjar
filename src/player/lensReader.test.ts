import { Box3, BoxGeometry, Group, Mesh, PlaneGeometry, Ray, Scene, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { LensGrid, sceneryOf } from './lensGrid';

const FRAME = 1 / 60;

/** The worker's own code behind the browser's interface: it answers when told to, or breaks. */
class StandIn {
  static last: StandIn;
  static handle: (event: { data: unknown }) => void;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: Pick<ErrorEvent, 'message' | 'preventDefault'>) => void) | null = null;
  private readonly mail: unknown[] = [];

  constructor() { StandIn.last = this; }
  postMessage(data: unknown, transfer: Transferable[]): void { this.mail.push(structuredClone(data, { transfer })); }
  terminate(): void { this.mail.length = 0; }

  answer(): void {
    vi.stubGlobal('self', { postMessage: (data: unknown, how: StructuredSerializeOptions) => this.onmessage!({ data: structuredClone(data, how) }) });
    for (const data of this.mail.splice(0)) StandIn.handle({ data });
  }
}

beforeEach(async () => {
  const self: { onmessage?: typeof StandIn.handle } = {};
  vi.stubGlobal('self', self);
  vi.resetModules();
  await import('./lens.worker');
  StandIn.handle = self.onmessage!;
  vi.stubGlobal('Worker', StandIn);
});
afterEach(() => { vi.unstubAllGlobals(); });

/** A lane of awnings and arches along x, one every 10 m, with a wall behind that has a collider. */
function lane(length: number): { scene: Scene; collision: CollisionWorld; meshes: Mesh[] } {
  const meshes: Mesh[] = [];
  for (let x = 0; x < length; x += 10) {
    const cloth = new Mesh(new PlaneGeometry(3, 2, 5, 4).rotateX(-1.3));
    cloth.position.set(x, 2.6, 1);
    const beam = new Mesh(new BoxGeometry(4, 0.4, 0.4, 6, 1, 1).toNonIndexed());
    beam.position.set(x + 5, 3.2, -1);
    beam.rotation.y = 0.4;
    meshes.push(cloth, beam);
  }
  const wall = new Mesh(new BoxGeometry(length, 9, 0.5));
  wall.position.set(length / 2, 4.5, 4);
  meshes.push(wall);
  for (const mesh of meshes) mesh.receiveShadow = true;
  const world = new Group().add(...meshes);
  world.name = 'world';
  const collision = new CollisionWorld();
  collision.add(new Box3().setFromObject(wall));
  return { scene: new Scene().add(world), collision, meshes };
}

/** Frames in which the worker answers, until all is read and entered. */
function settle(grid: LensGrid, x: number): void {
  for (let i = 0; i < 40; i++) {
    grid.readOn(x, 0, FRAME);
    StandIn.last.answer();
  }
}

const places = (from: number, to: number): Vector3[] => {
  const found: Vector3[] = [];
  for (let x = from; x < to; x += 0.31) for (let y = 1.2; y < 9; y += 0.29) for (let z = -2.5; z < 5; z += 0.3) found.push(new Vector3(x, y, z));
  return found;
};

describe('LensReader', () => {
  it('fills the same cells as reading here and now does, and leaves the drawn shapes as they are', () => {
    const { scene, collision, meshes } = lane(30);
    const before = meshes.map((m) => Array.from(m.geometry.getAttribute('position').array));
    const aside = sceneryOf(scene, collision)!;
    settle(aside, 10);
    vi.stubGlobal('Worker', undefined);
    const here = sceneryOf(scene, collision)!;
    here.read(10, 0);
    let filled = 0;
    for (const p of places(-3, 33)) {
      expect(aside.filled(p.x, p.y, p.z)).toBe(here.filled(p.x, p.y, p.z));
      if (here.filled(p.x, p.y, p.z)) filled++;
      const ray = new Ray(p, new Vector3(0.3, 0.2, 0.93).normalize());
      expect(aside.crosses(ray, 2)).toBe(here.crosses(ray, 2));
    }
    expect(filled).toBeGreaterThan(50);
    expect(meshes.map((m) => Array.from(m.geometry.getAttribute('position').array))).toEqual(before);
  });

  it('does not wait: until the worker answers there is nothing in the way', () => {
    const { scene, collision } = lane(30);
    const grid = sceneryOf(scene, collision)!;
    for (let i = 0; i < 10; i++) grid.readOn(0, 0, FRAME);
    expect(grid.hit(new Vector3(0, 1.8, 1), new Vector3(0, 1, 0), 3)).toBe(3);
    settle(grid, 0);
    expect(grid.hit(new Vector3(0, 1.8, 1), new Vector3(0, 1, 0), 3)).toBeLessThan(1);
  });

  it('reads on by itself when the worker breaks down', () => {
    const { scene, collision } = lane(30);
    const grid = sceneryOf(scene, collision)!;
    grid.readOn(0, 0, FRAME);
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    StandIn.last.onerror!({ message: 'no module workers', preventDefault: () => undefined });
    for (let i = 0; i < 200; i++) grid.readOn(0, 0, FRAME);
    expect(grid.hit(new Vector3(0, 1.8, 1), new Vector3(0, 1, 0), 3)).toBeLessThan(1);
    expect(warned).toHaveBeenCalledOnce();
  });

  it('leaves the frame after a late one alone, but never two in a row', () => {
    const { scene } = lane(10);
    const grid = new LensGrid(scene.getObjectByName('world')!);
    const over = (): boolean => grid.hit(new Vector3(0, 1.8, 1), new Vector3(0, 1, 0), 3) < 1;
    const LATE = 0.05;
    grid.readOn(0, 0, LATE);
    expect(over()).toBe(false);
    grid.readOn(0, 0, LATE);
    expect(over()).toBe(true);
  });

  it('lets go of what is far behind him, and never of what is round him', () => {
    const { scene, meshes } = lane(400);
    meshes.at(-1)!.removeFromParent();
    const grid = new LensGrid(scene.getObjectByName('world')!, undefined, 100_000);
    const over = (x: number): boolean => grid.hit(new Vector3(x, 1.8, 1), new Vector3(0, 1, 0), 3) < 1;
    for (let i = 0; i < 100; i++) grid.readOn(0, 0, FRAME);
    expect([over(0), over(300)]).toEqual([true, false]);
    for (let x = 0; x <= 300; x += 0.5) {
      grid.readOn(x, 0, FRAME);
      if (x % 10 === 0) expect(over(x), `at ${x} m`).toBe(true);
    }
    for (let i = 0; i < 100; i++) grid.readOn(300, 0, FRAME);
    expect([over(0), over(300)]).toEqual([false, true]);
  });

  it('does not start afresh for ever when what is round him alone is more than there is room for', () => {
    const { scene } = lane(30);
    const grid = new LensGrid(scene.getObjectByName('world')!, undefined, 1);
    const listed = vi.spyOn(Math, 'hypot');
    for (let i = 0; i < 100; i++) grid.readOn(0, 0, FRAME);
    listed.mockClear();
    for (let i = 0; i < 100; i++) grid.readOn(0, 0, FRAME);
    expect(listed.mock.calls.length).toBeLessThanOrEqual(100);
  });
});
