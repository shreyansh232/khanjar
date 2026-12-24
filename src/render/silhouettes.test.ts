import { BufferGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { Silhouettes } from './silhouettes';

describe('Silhouettes', () => {
  const picture = new Texture();
  const wall = new Mesh(new BufferGeometry(), new MeshStandardMaterial({ map: new Texture() }));
  const crown = new Mesh(new BufferGeometry(), new MeshStandardMaterial({ map: picture, alphaTest: 0.4 }));
  const own = [wall.material, crown.material];
  const silhouettes = new Silhouettes(new Group().add(wall, crown));

  it('lets light through what has holes, and only there', () => {
    let worn: MeshBasicMaterial[] = [];
    silhouettes.during(() => { worn = [wall.material, crown.material] as unknown as MeshBasicMaterial[]; });
    const [wallShape, crownShape] = worn;
    expect(crownShape.alphaHash).toBe(true);
    expect(crownShape.map).toBe(picture);
    expect(wallShape.alphaHash).toBe(false);
    expect(wallShape.map).toBeNull();
  });

  it('leaves everything its own material between two drawings', () => {
    expect([wall.material, crown.material]).toEqual(own);
  });
});
