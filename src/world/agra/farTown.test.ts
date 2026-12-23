import { BoxGeometry, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { FarTown } from './farTown';

describe('the far town in one draw', () => {
  const [simple, simplest] = [new BoxGeometry(1, 1, 1, 2, 2, 2), new BoxGeometry()];
  let step = 0;
  const at = (now: number, town: FarTown) => {
    step = now;
    town.follow();
    return town.getVisibleAt(0) ? town.getGeometryIdAt(0) : 'nothing';
  };

  it('leaves a plot to its own meshes near by, then shows its simple shapes in turn', () => {
    const town = new FarTown([{ firstShape: 1, shapes: [simple, simplest] }], () => step, new MeshStandardMaterial());
    const [near, middle, far] = [at(0, town), at(1, town), at(2, town)];
    expect(near).toBe('nothing');
    expect(middle).not.toBe(far);
    expect([middle, far]).not.toContain('nothing');
    expect(at(0, town)).toBe('nothing');
  });

  it('shows nothing past the last simple shape', () => {
    const town = new FarTown([{ firstShape: 1, shapes: [simple] }], () => step, new MeshStandardMaterial());
    expect(at(1, town)).not.toBe('nothing');
    expect(at(2, town)).toBe('nothing');
  });
});
