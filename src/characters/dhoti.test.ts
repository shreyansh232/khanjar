import type { Object3D, SkinnedMesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { fitDhoti } from './dhoti';

// The project has no Node types, and only tests of the shipped figures read from the disk.
const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

async function figure(id: string): Promise<Object3D> {
  const bytes = readFileSync(`public/assets/characters/${id}.glb`);
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return (await new GLTFLoader().parseAsync(data, '')).scene;
}

/** Points of `name` that hang, however little, on a sash's chain. */
function onSash(person: Object3D, name: string): number {
  const { geometry, skeleton } = person.getObjectByName(name) as SkinnedMesh;
  const [bones, weights] = [geometry.getAttribute('skinIndex'), geometry.getAttribute('skinWeight')];
  let count = 0;
  for (let i = 0; i < bones.count; i++) {
    if ([0, 1, 2, 3].some((k) => weights.getComponent(i, k) > 0 && skeleton.bones[bones.getComponent(i, k)].name.startsWith('sash'))) count++;
  }
  return count;
}

const triangles = (person: Object3D, name: string): number => (person.getObjectByName(name) as SkinnedMesh).geometry.getIndex()!.count / 3;

describe('the dhoti', () => {
  it('has its fan of pleats held by the cloth, near and far, and no skin under it to come through', async () => {
    const man = await figure('man_dhoti');
    const before = [triangles(man, 'skin'), triangles(man, 'far')];
    expect(onSash(man, 'garment')).toBeGreaterThan(0);
    fitDhoti(man);
    expect([onSash(man, 'garment'), onSash(man, 'far')]).toEqual([0, 0]);
    expect(triangles(man, 'skin')).toBeLessThan(before[0]);
    expect(triangles(man, 'far')).toBeLessThan(before[1]);
  });

  it('is nobody else’s: a sash’s ends go on swinging', async () => {
    const man = await figure('man_jama');
    const before = [onSash(man, 'garment'), triangles(man, 'skin')];
    fitDhoti(man);
    expect([onSash(man, 'garment'), triangles(man, 'skin')]).toEqual(before);
  });
});
