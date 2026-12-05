// Procedural ranged props: the recurve bow, an arrow, the quiver of arrows, the throwing knife and the
// knife cache. Frames: the bow's grip is the origin, its limbs run along ±Y and the arrow flies along +Z
// (the string sits behind the grip at -Z); arrows and knives point their tips along +Z, centred on the origin.
import {
  AdditiveBlending, CanvasTexture, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry,
  BoxGeometry, BufferGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, Group, Line, LineBasicMaterial,
  TubeGeometry, Vector3,
} from 'three';
import { material, part, fuse, shared, STEEL, WOOD } from './props';

const LEATHER = 0x6a3d22;
const FEATHER = 0xb3342a;
const HORN = 0xe9dcc0;

/** Half-length of a limb from the grip to the string notch, m. */
const LIMB = 0.66;
/** Where the string rests behind the grip, m. */
export const STRING_REST = -0.2;
export const ARROW_LENGTH = 0.76;

/** One limb of a recurve: swept back toward the archer, tip curling forward again. `side` is +1 up, -1 down. */
function limbGeometry(side: number): BufferGeometry {
  const curve = new CatmullRomCurve3([
    new Vector3(0, side * 0.04, 0.0),
    new Vector3(0, side * 0.26, -0.06),
    new Vector3(0, side * 0.5, -0.17),
    new Vector3(0, side * 0.64, -0.215),
    new Vector3(0, side * LIMB, -0.19),
  ]);
  return new TubeGeometry(curve, 14, 0.016, 6);
}

export interface Bow {
  readonly group: Group;
  /** Moves the string's middle to `nock` (bow-local); the string rests at STRING_REST. */
  pull(nock: Vector3): void;
}

export function bowProp(): Bow {
  const g = new Group();
  const wood = material(WOOD, 0, 0.55);
  g.add(part(shared('bowLimbUp', () => limbGeometry(1)), wood));
  g.add(part(shared('bowLimbDown', () => limbGeometry(-1)), wood));
  g.add(part(shared('bowGrip', () => new CylinderGeometry(0.022, 0.022, 0.14, 8)), material(LEATHER, 0, 0.8)));
  const tip = shared('bowTip', () => new ConeGeometry(0.014, 0.05, 6));
  for (const side of [1, -1]) {
    const horn = part(tip, material(HORN, 0, 0.5), side * (LIMB + 0.015));
    horn.position.z = -0.19;
    horn.rotation.x = side > 0 ? 0 : Math.PI;
    g.add(horn);
  }
  const body = fuse(g);
  const points = [new Vector3(0, LIMB, -0.19), new Vector3(0, 0, STRING_REST), new Vector3(0, -LIMB, -0.19)];
  const string = new Line(new BufferGeometry().setFromPoints(points), new LineBasicMaterial({ color: 0xf1e8cf }));
  string.frustumCulled = false;
  body.add(string);
  return {
    group: body,
    pull(nock: Vector3): void {
      const position = string.geometry.getAttribute('position');
      position.setXYZ(1, nock.x, nock.y, nock.z);
      position.needsUpdate = true;
    },
  };
}

/** Arrow: wooden shaft, steel head at +Z, three red fletchings at the tail. */
export function arrowProp(): Group {
  const g = new Group();
  const half = ARROW_LENGTH / 2;
  const shaft = part(shared('arrowShaft', () => new CylinderGeometry(0.011, 0.011, ARROW_LENGTH, 5).rotateX(Math.PI / 2)),
    material(0xc9a36a, 0, 0.7));
  const head = part(shared('arrowHead', () => new ConeGeometry(0.026, 0.1, 4).rotateX(Math.PI / 2)),
    material(STEEL, 0.8, 0.35));
  head.position.z = half + 0.03;
  g.add(shaft, head);
  const vane = shared('arrowVane', () => new BoxGeometry(0.004, 0.06, 0.14));
  for (let i = 0; i < 3; i++) {
    const feather = part(vane, material(FEATHER, 0, 0.9));
    feather.position.z = -half + 0.07;
    feather.rotation.z = (i * Math.PI * 2) / 3;
    feather.translateY(0.026);
    g.add(feather);
  }
  return fuse(g);
}

/** The quiver on the back: a leather tube with a flap and a bundle of fletched arrows. +Y is up the tube. */
export function quiverProp(): Group {
  const g = new Group();
  const leather = material(LEATHER, 0, 0.8);
  g.add(part(shared('quiverTube', () => new CylinderGeometry(0.065, 0.055, 0.5, 10)), leather));
  g.add(part(shared('quiverRim', () => new CylinderGeometry(0.072, 0.072, 0.04, 10)), material(0x3a2414, 0, 0.7), 0.25));
  const shaft = shared('quiverShaft', () => new CylinderGeometry(0.006, 0.006, 0.28, 5));
  const vane = shared('quiverVane', () => new ConeGeometry(0.024, 0.07, 4));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const x = Math.cos(a) * 0.028;
    const z = Math.sin(a) * 0.028;
    const stem = part(shaft, material(0xc9a36a, 0, 0.7), 0.38 + (i % 2) * 0.03);
    stem.position.x = x;
    stem.position.z = z;
    const fletch = part(vane, material(FEATHER, 0, 0.9), 0.5 + (i % 2) * 0.03);
    fletch.position.x = x;
    fletch.position.z = z;
    g.add(stem, fletch);
  }
  return fuse(g);
}

/** Throwing knife: a leaf blade at +Z, a wrapped grip behind it. Centred on its balance point. */
export function throwingKnifeProp(): Group {
  const g = new Group();
  const blade = part(shared('throwBlade', () => new ConeGeometry(0.02, 0.2, 4).rotateX(Math.PI / 2).scale(1, 0.35, 1)),
    material(0xdfe3e8, 0.9, 0.22));
  blade.position.z = 0.1;
  const grip = part(shared('throwGrip', () => new CylinderGeometry(0.011, 0.012, 0.1, 6).rotateX(Math.PI / 2)),
    material(LEATHER, 0, 0.8));
  grip.position.z = -0.06;
  const pommel = part(shared('throwPommel', () => new CylinderGeometry(0.016, 0.016, 0.012, 8).rotateX(Math.PI / 2)),
    material(0xd4a63a, 0.7, 0.35));
  pommel.position.z = -0.115;
  g.add(blade, grip, pommel);
  return fuse(g);
}

/** A knife cache: a leather roll on the ground with three hilts showing, glinting gold ties. */
export function knifeCacheProp(): Group {
  const g = new Group();
  const roll = part(shared('cacheRoll', () => new CylinderGeometry(0.11, 0.11, 0.42, 10).rotateZ(Math.PI / 2)),
    material(0x7a4a2a, 0, 0.8), 0.11);
  g.add(roll);
  for (const x of [-0.14, 0, 0.14]) {
    const tie = part(shared('cacheTie', () => new CylinderGeometry(0.118, 0.118, 0.025, 10).rotateZ(Math.PI / 2)),
      material(0xd4a63a, 0.7, 0.35), 0.11);
    tie.position.x = x;
    g.add(tie);
  }
  const hilt = shared('cacheHilt', () => new CylinderGeometry(0.011, 0.012, 0.1, 6));
  for (const x of [-0.1, 0.0, 0.1]) {
    const h = part(hilt, material(LEATHER, 0, 0.8), 0.24);
    h.position.x = x;
    h.rotation.z = x * 1.2;
    g.add(h);
  }
  return fuse(g);
}


/** Length and width of the glowing streak an arrow leaves in flight, m. */
const TRAIL_LENGTH = 4.2;
const TRAIL_WIDTH = 0.07;

/** A faint additive streak (two crossed fading strips) trailing behind an arrow's tail, so incoming fire reads. */
export function arrowTrail(): Group {
  const g = new Group();
  g.name = 'trail';
  const material = trailMaterial();
  const strip = shared('trailStrip', () => new PlaneGeometry(TRAIL_LENGTH, TRAIL_WIDTH).rotateY(Math.PI / 2));
  for (const roll of [0, Math.PI / 2]) {
    const mesh = new Mesh(strip, material);
    mesh.rotation.z = roll;
    mesh.position.z = -ARROW_LENGTH / 2 - TRAIL_LENGTH / 2;
    g.add(mesh);
  }
  return g;
}

let trailMat: MeshBasicMaterial | null = null;
function trailMaterial(): MeshBasicMaterial {
  if (trailMat) return trailMat;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 4;
  const c = canvas.getContext('2d');
  if (c) {
    const fade = c.createLinearGradient(0, 0, 64, 0);
    fade.addColorStop(0, 'rgba(255,250,230,1)');
    fade.addColorStop(0.5, 'rgba(255,230,180,0.55)');
    fade.addColorStop(1, 'rgba(255,220,160,0)');
    c.fillStyle = fade;
    c.fillRect(0, 0, 64, 4);
  }
  trailMat = new MeshBasicMaterial({
    map: new CanvasTexture(canvas), transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide,
  });
  return trailMat;
}
