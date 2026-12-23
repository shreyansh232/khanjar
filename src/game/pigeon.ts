// The Qasid's courier pigeon: the bird, and the wicker basket it waits in on the overlook. That the couriers read a
// fort from what a pigeon does over it is this story's invention; that Agra kept pigeons on its roofs is not.
import { BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, SphereGeometry, type Scene } from 'three';
import { PIGEON_BASKET } from './places';

const GREY = new MeshStandardMaterial({ color: 0x8d939c, roughness: 0.75 });
/** Wings and tail carry their own colours, feather by feather. */
const FEATHERS = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: 2 });
const DARK = new MeshStandardMaterial({ color: 0x4a5560, roughness: 0.55 });
/** The neck shines green and violet as it turns. */
const NECK = new MeshStandardMaterial({ color: 0x3d5f58, roughness: 0.32, metalness: 0.45 });
const PLUMAGE = { pale: new Color(0xb4b9c1), grey: new Color(0x868d98), dark: new Color(0x2c3037) };
const WICKER = new MeshStandardMaterial({ color: 0x9c7440, roughness: 0.95 });
const WICKER_DARK = new MeshStandardMaterial({ color: 0x6d4d28, roughness: 0.95 });

/** Wing beats a second, how far a wing lifts, radians, and the share of time it glides. */
const BEATS = 6.5;
const LIFT = 0.95;
/** The outer half of the wing follows the inner by this much of a beat, and bends this far, radians. */
const TRAIL = 0.16;
const BEND = 0.6;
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
  add(new Mesh(ball, NECK), 0, 0.035, 0.105, 0.036, 0.04, 0.05);
  add(new Mesh(ball, GREY), 0, 0.07, 0.14, 0.03, 0.03, 0.034);
  add(new Mesh(new CylinderGeometry(0.2, 1, 1, 6), DARK), 0, 0.064, 0.182, 0.008, 0.022, 0.008).rotation.x = Math.PI / 2;
  add(new Mesh(tail(), FEATHERS), 0, 0.01, -0.1, 1, 1, 1);
  const wings = [1, -1].map((side) => {
    const shoulder = new Group();
    shoulder.position.set(side * 0.045, 0.03, 0.03);
    shoulder.scale.x = side;
    const wrist = new Group();
    wrist.position.x = WRIST;
    for (const [joint, from, to] of [[shoulder, 0, WRIST], [wrist, WRIST, SPAN]] as const) {
      const mesh = new Mesh(wing(from, to), FEATHERS);
      mesh.castShadow = true;
      joint.add(mesh);
    }
    shoulder.add(wrist);
    root.add(shoulder);
    return { shoulder, wrist, side };
  });
  return {
    root,
    pose(t, flying) {
      const gliding = Math.sin(t * 0.9) > 1 - 2 * GLIDE;
      const beat = t * BEATS * Math.PI * 2;
      const lift = !flying ? -0.5 : gliding ? 0.18 + 0.05 * Math.sin(t * 3) : Math.sin(beat) * LIFT;
      const bend = !flying ? 0 : gliding ? -0.12 : Math.sin(beat - TRAIL * Math.PI * 2) * BEND - 0.1;
      for (const { shoulder, wrist, side } of wings) {
        shoulder.rotation.z = side * lift;
        shoulder.rotation.y = flying ? 0 : side * 1.25;
        wrist.rotation.z = bend;
      }
    },
  };
}

/** Half a wing's length and where it bends, m; its leading and trailing edge along it, and how far it is cambered. */
const SPAN = 0.34;
const WRIST = 0.15;
const EDGES: readonly (readonly [x: number, front: number, back: number])[] = [
  [0, 0.05, -0.1], [0.06, 0.072, -0.105], [0.15, 0.092, -0.1], [0.23, 0.06, -0.092], [0.3, 0.006, -0.082], [SPAN, -0.052, -0.072],
];
const CAMBER = 0.014;
/** Bands across a wing from front to back, as shares of its depth: two of them are the dark bars of a rock pigeon. */
const BANDS: readonly (readonly [to: number, colour: keyof typeof PLUMAGE])[] = [
  [0.45, 'pale'], [0.55, 'dark'], [0.72, 'pale'], [0.84, 'dark'], [1, 'grey'],
];
/** Beyond this the long feathers are dark, m. */
const TIP = 0.25;

type Point = readonly [number, number, number];

/** Flat facets, each of one colour. */
class Facets {
  private readonly at: number[] = [];
  private readonly colour: number[] = [];

  quad(a: Point, b: Point, c: Point, d: Point, { r, g, b: blue }: Color): void {
    for (const p of [a, b, c, a, c, d]) {
      this.at.push(...p);
      this.colour.push(r, g, blue);
    }
  }

  done(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.at, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colour, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
}

/** The part of a wing between `from` and `to` along +X, measured from `from`. */
function wing(from: number, to: number): BufferGeometry {
  const facets = new Facets();
  const xs = [...new Set([from, ...EDGES.map(([x]) => x).filter((x) => x > from && x < to), to])];
  const on = (x: number, depth: number): Point => {
    const i = Math.max(1, EDGES.findIndex(([at]) => at >= x));
    const [a, b] = [EDGES[i - 1], EDGES[i]];
    const k = (x - a[0]) / (b[0] - a[0]);
    const front = a[1] + (b[1] - a[1]) * k;
    const back = a[2] + (b[2] - a[2]) * k;
    return [x - from, CAMBER * Math.sin(Math.PI * Math.min(1, depth * 1.4)) * (1 - x / SPAN), front + (back - front) * depth];
  };
  for (let i = 1; i < xs.length; i++) {
    let front = 0;
    for (const [back, colour] of BANDS) {
      const dark = (xs[i - 1] + xs[i]) / 2 > TIP;
      facets.quad(on(xs[i - 1], front), on(xs[i], front), on(xs[i], back), on(xs[i - 1], back), PLUMAGE[dark ? 'dark' : colour]);
      front = back;
    }
  }
  return facets.done();
}

/** A spread tail with a dark band at its end. */
function tail(): BufferGeometry {
  const facets = new Facets();
  const feathers = 6;
  const at = (i: number, out: number): Point => {
    const angle = (i / feathers - 0.5) * 0.8;
    return [Math.sin(angle) * out, 0.004 * Math.cos(angle * 3), -Math.cos(angle) * out];
  };
  for (let i = 0; i < feathers; i++) {
    facets.quad(at(i, 0.02), at(i + 1, 0.02), at(i + 1, 0.12), at(i, 0.12), PLUMAGE.grey);
    facets.quad(at(i, 0.12), at(i + 1, 0.12), at(i + 1, 0.16), at(i, 0.16), PLUMAGE.dark);
  }
  return facets.done();
}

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
