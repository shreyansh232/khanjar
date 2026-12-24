import { BufferGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { wearSilhouettes } from './silhouettes';

describe('wearSilhouettes', () => {
  const picture = new Texture();
  const wall = new Mesh(new BufferGeometry(), new MeshStandardMaterial({ map: new Texture() }));
  const crown = new Mesh(new BufferGeometry(), new MeshStandardMaterial({ map: picture, alphaTest: 0.4 }));
  const world = new Group().add(wall, crown);
  const own = [wall.material, crown.material];
  const undress = wearSilhouettes(world);
  const [wallShape, crownShape] = [wall.material, crown.material] as unknown as MeshBasicMaterial[];

  it('lets light through what has holes, and only there', () => {
    expect(crownShape.alphaHash).toBe(true);
    expect(crownShape.map).toBe(picture);
    expect(wallShape.alphaHash).toBe(false);
    expect(wallShape.map).toBeNull();
  });

  it('gives everything its own material back', () => {
    undress();
    expect([wall.material, crown.material]).toEqual(own);
  });
});
