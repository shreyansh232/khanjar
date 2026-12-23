import { BoxGeometry, Group, LOD, MeshStandardMaterial, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { FarTown } from './farTown';

describe('the far town in one draw', () => {
  const lod = new LOD();
  for (const from of [0, 45, 70]) lod.addLevel(new Group(), from);
  const [simple, simplest] = [new BoxGeometry(1, 1, 1, 2, 2, 2).toNonIndexed(), new BoxGeometry().toNonIndexed()];
  const camera = new PerspectiveCamera();
  const from = (distance: number, town: FarTown) => {
    camera.position.set(distance, 0, 0);
    camera.updateMatrixWorld();
    lod.update(camera);
    town.follow();
    return town.getVisibleAt(0) ? town.getGeometryIdAt(0) : 'nothing';
  };

  it('leaves a plot to its own meshes near by, then shows its simple shapes in turn', () => {
    const town = new FarTown([{ switch: lod, firstShape: 1, shapes: [simple, simplest] }], new MeshStandardMaterial());
    const [near, middle, far] = [from(10, town), from(50, town), from(100, town)];
    expect(near).toBe('nothing');
    expect(middle).not.toBe(far);
    expect([middle, far]).not.toContain('nothing');
    expect(from(10, town)).toBe('nothing');
  });

  it('shows nothing past the last simple shape', () => {
    const town = new FarTown([{ switch: lod, firstShape: 1, shapes: [simple] }], new MeshStandardMaterial());
    expect(from(50, town)).not.toBe('nothing');
    expect(from(100, town)).toBe('nothing');
  });
});
