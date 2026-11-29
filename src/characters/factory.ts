// PLACEHOLDER (characters agent replaces): coloured capsules with no animation.
import { CapsuleGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import type { Character, CharacterFactory, CharacterRole } from '../core/types';

const ROLE_COLOURS: Record<CharacterRole, number> = {
  player: 0xf2efe6, civilian: 0x8a6a4a, guard: 0x7a2020, target: 0xd4af37,
};

export async function loadCharacters(): Promise<CharacterFactory> {
  return {
    create(role: CharacterRole): Character {
      const root = new Group();
      const body = new Mesh(new CapsuleGeometry(0.3, 1.2), new MeshStandardMaterial({ color: ROLE_COLOURS[role] }));
      body.position.y = 0.9;
      root.add(body);
      return { root, play: () => undefined, update: () => undefined };
    },
  };
}
