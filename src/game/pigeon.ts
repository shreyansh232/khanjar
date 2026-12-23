// The Qasid's courier pigeon: the bird, and the wicker basket it waits in on the overlook. That the couriers read a
// fort from what a pigeon does over it is this story's invention; that Agra kept pigeons on its roofs is not.
import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, SphereGeometry, type Scene } from 'three';
import { PIGEON_BASKET } from './places';

const GREY = new MeshStandardMaterial({ color: 0x8d939c, roughness: 0.75 });
const PALE = new MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.8, side: 2 });
const DARK = new MeshStandardMaterial({ color: 0x4a5560, roughness: 0.55 });
const WICKER = new MeshStandardMaterial({ color: 0x9c7440, roughness: 0.95 });
const WICKER_DARK = new MeshStandardMaterial({ color: 0x6d4d28, roughness: 0.95 });

/** Wing beats a second, how far a wing lifts, radians, and the share of time it glides. */
const BEATS = 6.5;
const LIFT = 0.95;
const GLIDE = 0.35;

export interface Bird {
  readonly root: Group;
  /** Wings at `t` seconds; `flying` false folds them. */
  pose(t: number, flying: boolean): void;
}

/** A pigeon facing +Z, its breast at the origin. */
export function makePigeon(): Bird {
  const root = new Group();
  root.name = 'pigeon';
  const add = (mesh: Mesh, x: number, y: number, z: number, sx: number, sy: number, sz: number): Mesh => {
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true;
    root.add(mesh);
    return mesh;
  };
  const ball = new SphereGeometry(1, 12, 8);
  add(new Mesh(ball, GREY), 0, 0, 0, 0.062, 0.06, 0.125);
  add(new Mesh(ball, DARK), 0, 0.035, 0.105, 0.036, 0.04, 0.05); // the dark, glossy neck
  add(new Mesh(ball, GREY), 0, 0.07, 0.14, 0.03, 0.03, 0.034);
  add(new Mesh(new CylinderGeometry(0.2, 1, 1, 6), DARK), 0, 0.064, 0.182, 0.008, 0.022, 0.008).rotation.x = Math.PI / 2;
  add(new Mesh(fan(0.05, 0.1, 0.15), PALE), 0, 0.01, -0.1, 1, 1, -1);
  const wings = [1, -1].map((side) => {
    const shoulder = new Group();
    shoulder.position.set(side * 0.045, 0.03, 0.03);
    const wing = new Mesh(wingShape(), PALE);
    wing.scale.x = side;
    wing.castShadow = true;
    shoulder.add(wing);
    root.add(shoulder);
    return { shoulder, side };
  });
  return {
    root,
    pose(t, flying) {
      const gliding = Math.sin(t * 0.9) > 1 - 2 * GLIDE;
      const lift = !flying ? -0.5 : gliding ? 0.18 + 0.05 * Math.sin(t * 3) : Math.sin(t * BEATS * Math.PI * 2) * LIFT;
      for (const { shoulder, side } of wings) {
        shoulder.rotation.z = side * lift;
        shoulder.rotation.y = flying ? 0 : side * 1.25;
      }
    },
  };
}

function triangles(points: readonly (readonly [number, number, number])[], faces: readonly number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(faces.flatMap((i) => [...points[i]]), 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** A tail: narrow at the rump, spread at the end. */
const fan = (near: number, far: number, length: number): BufferGeometry =>
  triangles([[-near / 2, 0, 0], [near / 2, 0, 0], [far, 0, length], [0, 0.006, length * 1.1], [-far, 0, length]], [0, 1, 3, 1, 2, 3, 0, 3, 4]);

/** One wing, out along +X: a broad inner half and a swept, pointed hand. */
const wingShape = (): BufferGeometry =>
  triangles([[0, 0, 0.07], [0.15, 0.012, 0.09], [0.34, 0, -0.05], [0.16, 0, -0.07], [0, 0, -0.08]], [0, 1, 4, 1, 3, 4, 1, 2, 3]);

/** The basket on the overlook with the bird in it until it is let go. */
export class PigeonBasket {
  private readonly bird = makePigeon();
  private clock = 0;

  constructor(scene: Scene) {
    const { x, y, z } = PIGEON_BASKET;
    const basket = new Group();
    basket.name = 'pigeon-basket';
    basket.position.set(x, y, z);
    const part = (geometry: BufferGeometry, material: MeshStandardMaterial, height: number): void => {
      const mesh = new Mesh(geometry, material);
      mesh.position.y = height;
      mesh.castShadow = mesh.receiveShadow = true;
      basket.add(mesh);
    };
    part(new CylinderGeometry(0.27, 0.22, 0.26, 14, 1, true), WICKER, 0.13);
    part(new CylinderGeometry(0.22, 0.22, 0.02, 14), WICKER_DARK, 0.02);
    for (const height of [0.05, 0.14, 0.25]) part(new CylinderGeometry(0.265 + height * 0.05, 0.255 + height * 0.05, 0.025, 14, 1, true), WICKER_DARK, height);
    this.bird.root.position.y = 0.2;
    this.bird.root.rotation.y = -Math.PI / 2;
    this.bird.pose(0, false);
    basket.add(this.bird.root);
    scene.add(basket);
  }

  /** The bird is home (or gone). */
  set home(home: boolean) { this.bird.root.visible = home; }

  /** It looks about, the way pigeons do: in jerks. */
  update(dt: number): void {
    this.clock += dt;
    this.bird.root.rotation.y = -Math.PI / 2 + Math.round(Math.sin(this.clock * 0.8) * 2) * 0.22;
  }
}
