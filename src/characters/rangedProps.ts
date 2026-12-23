// Ranged props: the recurve bow, an arrow, the quiver of arrows, the throwing knife and the
// knife cache. Frames: the bow's grip is the origin, its limbs run along ±Y and the arrow flies along +Z
// (the string sits behind the grip at -Z); arrows and knives point their tips along +Z, centred on the origin.
import {
  AdditiveBlending, BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Group, Line, LineBasicMaterial, Mesh, MeshBasicMaterial,
  PlaneGeometry, Vector3,
} from 'three';
import { arm } from './arms';
import { fuse, material, part, shared } from './props';

const LEATHER = 0x6a3d22;
const BRASS = 0xb98a3e;

/** The string's notch at each limb's end, from the grip: along the bow and behind it, m. */
const LIMB = 0.655;
const STRING_TIP = -0.18;
/** Where the string rests behind the grip, m. */
export const STRING_REST = -0.2;
export const ARROW_LENGTH = 0.76;

export interface Bow {
  readonly group: Group;
  /** Moves the string's middle to `nock` (bow-local); the string rests at STRING_REST. */
  pull(nock: Vector3): void;
}

export function bowProp(): Bow {
  const g = new Group().add(arm('bow'));
  const tip = [LIMB, STRING_TIP] as const;
  const points = [new Vector3(0, tip[0], tip[1]), new Vector3(0, 0, STRING_REST), new Vector3(0, -tip[0], tip[1])];
  const string = new Line(new BufferGeometry().setFromPoints(points), new LineBasicMaterial({ color: 0xf1e8cf }));
  string.frustumCulled = false;
  g.add(string);
  return {
    group: g,
    pull(nock: Vector3): void {
      const position = string.geometry.getAttribute('position');
      position.setXYZ(1, nock.x, nock.y, nock.z);
      position.needsUpdate = true;
    },
  };
}

/** Arrow: reed shaft, bodkin head at +Z, three red feathers at the tail. */
export function arrowProp(): Group {
  return new Group().add(arm('arrow'));
}

/** The quiver on the back: tooled hide with gilt bands and a sheaf of arrows. +Y is up the tube. */
export function quiverProp(): Group {
  return new Group().add(arm('quiver'));
}

/** Throwing knife: a leaf blade at +Z, a turned grip behind it. Centred on its balance point. */
export function throwingKnifeProp(): Group {
  return new Group().add(arm('knife'));
}

/** A knife cache: a leather roll on the ground with three hilts showing, glinting gold ties. */
export function knifeCacheProp(): Group {
  const g = new Group();
  const roll = part(shared('cacheRoll', () => new CylinderGeometry(0.11, 0.11, 0.42, 10).rotateZ(Math.PI / 2)),
    material(0x7a4a2a, 0, 0.8), 0.11);
  g.add(roll);
  for (const x of [-0.14, 0, 0.14]) {
    const tie = part(shared('cacheTie', () => new CylinderGeometry(0.118, 0.118, 0.025, 10).rotateZ(Math.PI / 2)),
      material(BRASS, 0.7, 0.35), 0.11);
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
