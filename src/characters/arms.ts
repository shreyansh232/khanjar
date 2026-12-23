// The armoury: every weapon's shape, dyed once and shared by everyone who carries one. Shapes come from arms.glb,
// built by the same tool as the people (see public/assets/characters/ATTRIBUTION.md), so steel, gilt, hide and wood
// are described per vertex and one material draws them all.
import { BufferGeometry, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import { dyed, type Palette } from './dye';

export type ArmName =
  | 'talwar_hilt' | 'talwar_blade' | 'scabbard' | 'khanjar_hilt' | 'khanjar_blade' | 'khanjar_sheath' | 'spear' | 'dhal'
  | 'bow' | 'arrow' | 'quiver' | 'knife';

/** Bright steel, thumb-worn gilding, madder velvet on scabbards, lacquered hide. */
const FINISH: Palette = {
  steel: 0xc9ccd0, gold: 0xc79a4a, leather: 0x3d2415, wood: 0x6a4526, red: 0x6e1d18, pale: 0xc8ab78, dark: 0x1d1715, white: 0xe6dcc4,
};

const shapes = new Map<ArmName, BufferGeometry>();
let finish = new MeshStandardMaterial();

/** Fills the armoury from the loaded file. Until then weapons are empty shapes, which is all a test without files needs. */
export function stockArms(scene: Object3D, material: MeshStandardMaterial): void {
  finish = material;
  scene.traverse((o) => {
    if ((o as Mesh).isMesh) shapes.set(o.name as ArmName, dyed((o as Mesh).geometry, FINISH));
  });
}

export function arm(name: ArmName): Mesh {
  const mesh = new Mesh(shapes.get(name) ?? new BufferGeometry(), finish);
  mesh.castShadow = true;
  return mesh;
}
