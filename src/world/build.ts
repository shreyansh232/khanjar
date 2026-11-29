// PLACEHOLDER (world agent replaces): flat-coloured boxes from the layout plus basic light.
import {
  AmbientLight, BoxGeometry, Color, DirectionalLight, Mesh, MeshStandardMaterial, PlaneGeometry, Scene,
} from 'three';
import type { CollisionWorld } from '../core/collision';
import { BUILDINGS, GROUND_SIZE } from './layout';

/**
 * Builds every visual in the bazaar: ground, buildings, props, sky, lights.
 * Building and plank colliders already exist (colliders.ts); add colliders here only for props.
 */
export async function buildWorld(scene: Scene, _collision: CollisionWorld): Promise<void> {
  scene.background = new Color(0xe8c9a0);
  scene.add(new AmbientLight(0xffffff, 0.6));
  const sun = new DirectionalLight(0xffe0b0, 2);
  sun.position.set(30, 40, 10);
  scene.add(sun);

  const ground = new Mesh(new PlaneGeometry(GROUND_SIZE, GROUND_SIZE), new MeshStandardMaterial({ color: 0xa08060 }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const wall = new MeshStandardMaterial({ color: 0xc09070 });
  for (const b of BUILDINGS) {
    const mesh = new Mesh(new BoxGeometry(b.w, b.h, b.d), wall);
    mesh.position.set(b.x, b.h / 2, b.z);
    scene.add(mesh);
  }
}
