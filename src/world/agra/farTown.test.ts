import { BoxGeometry, Float32BufferAttribute, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { packed } from '../lean';
import { FarTown } from './farTown';

/** Painted a little brighter than white, as some trims are. */
const painted = (shape: BoxGeometry) => packed(shape.setAttribute('color', new Float32BufferAttribute(new Array(shape.getAttribute('position').count * 3).fill(1.125), 3)));

describe('the far town in one draw', () => {
  const [simple, simplest] = [painted(new BoxGeometry(1, 1, 1, 2, 2, 2)), painted(new BoxGeometry())];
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

  it('keeps the colours of its shapes', () => {
    const town = new FarTown([{ firstShape: 1, shapes: [simple] }], () => step, new MeshStandardMaterial());
    expect(town.geometry.getAttribute('color').getX(3)).toBe(1.125);
  });

  it('holds on to nothing it was given: the batch has its own copy, and the originals weigh as much again', () => {
    const plot = { firstShape: 1, shapes: [simple, simplest] };
    const town = new FarTown([plot], () => step, new MeshStandardMaterial());
    const held = Object.values(town).flat(2);
    for (const original of [plot, ...plot.shapes]) expect(held.includes(original)).toBe(false);
  });
});
