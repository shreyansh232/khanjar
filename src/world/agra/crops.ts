// The field crops: wheat and mustard as tufts of blades, instanced by the thousand in the furrows. Trees and flowers are
// the grown models of world/plants.ts; each crop here stands one metre high and is scaled like them.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, InstancedMesh, Matrix4, MeshStandardMaterial, PlaneGeometry, Quaternion,
  SRGBColorSpace, Vector3, type Material, type Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng, range, type Rng } from '../rand';
import { within } from './fading';
import { InSteps } from './inSteps';

export type CropSpecies = 'wheat' | 'mustard';
export interface CropSpec {
  readonly species: CropSpecies;
  readonly x: number;
  readonly z: number;
  /** Height, metres. */
  readonly h: number;
}
interface Crop {
  readonly leaves: BufferGeometry;
  readonly blooms: BufferGeometry | null;
}

const UP = new Vector3(0, 1, 0);
const TONES: Record<CropSpecies, readonly string[]> = { wheat: ['#8fa653', '#9bb05c', '#86994c'], mustard: ['#8a9c4c', '#95a653'] };
const MUSTARD_FLOWERS = ['#f0cf3a', '#e6c22e', '#f4d95a'];
/** Side of the squares of ground whose crops are drawn together, and how far off they are still drawn, metres. */
const PLOT = 24;
const REACH = 75;

/** Standing crops as instances; beyond `REACH` the furrows' own colour carries the field. */
export function plantCrops(specs: readonly CropSpec[]): Object3D {
  const leaf = new MeshStandardMaterial({ side: DoubleSide, roughness: 0.8, vertexColors: true });
  const petal = new MeshStandardMaterial({ map: petalTexture(), alphaTest: 0.4, side: DoubleSide, roughness: 0.7, vertexColors: true });
  const models: Record<CropSpecies, Crop> = { wheat: crop(createRng(71), false), mustard: crop(createRng(73), true) };
  const plots = byPlot(specs).flatMap((own) => {
    const { leaves, blooms } = models[own[0].species];
    return [instances(leaves, leaf, own, TONES[own[0].species]), ...(blooms ? [instances(blooms, petal, own, MUSTARD_FLOWERS)] : [])];
  });
  return new InSteps(plots.map((mesh) => within(REACH, mesh)), 'world:crops');
}

/** Plants of one kind standing near one another. */
function byPlot(specs: readonly CropSpec[]): CropSpec[][] {
  const plots = new Map<string, CropSpec[]>();
  for (const s of specs) {
    const key = `${s.species}:${Math.floor(s.x / PLOT)}:${Math.floor(s.z / PLOT)}`;
    const plot = plots.get(key);
    if (plot) plot.push(s);
    else plots.set(key, [s]);
  }
  return [...plots.values()];
}

/** One part of every clump in a plot. The same seed each time, so blades and flowers turn together. */
function instances(geometry: BufferGeometry, material: Material, own: readonly CropSpec[], tones: readonly string[]): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, own.length);
  const rng = createRng(own.length * 7);
  own.forEach((s, i) => {
    const girth = s.h * range(rng, 0.88, 1.15);
    mesh.setMatrixAt(i, new Matrix4().compose(new Vector3(s.x, 0, s.z), new Quaternion().setFromAxisAngle(UP, rng() * Math.PI * 2), new Vector3(girth, s.h, girth)));
    mesh.setColorAt(i, new Color(tones[i % tones.length]).multiplyScalar(range(rng, 0.88, 1.12)));
  });
  mesh.computeBoundingSphere();
  mesh.receiveShadow = true;
  return mesh;
}

/** One full blossom, rings of petals paling outward; tinted by the plant. */
function petalTexture(): CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable for petals');
  for (const [ring, count] of [[1, 11], [0.68, 9], [0.38, 7]] as const) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + ring * 2;
      const light = Math.round(150 + ring * 105);
      g.fillStyle = `rgb(${light},${light},${light})`;
      g.beginPath();
      g.ellipse(size / 2 + Math.cos(a) * size * 0.27 * ring, size / 2 + Math.sin(a) * size * 0.27 * ring, size * 0.2, size * 0.14, a, 0, Math.PI * 2);
      g.fill();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** One leaf card at `at`, facing any way, lit as if it lay on the surface of the crown round `heart`. */
function card(at: Vector3, heart: Vector3, size: number, rng: Rng): BufferGeometry {
  const plane = new PlaneGeometry(size, size);
  const turn = new Quaternion().setFromUnitVectors(UP, new Vector3(range(rng, -1, 1), range(rng, -1, 1), range(rng, -1, 1)).normalize());
  plane.applyQuaternion(turn).translate(at.x, at.y, at.z);
  const normal = plane.getAttribute('normal');
  const position = plane.getAttribute('position');
  const colour = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const out = new Vector3().fromBufferAttribute(position, i).sub(heart).normalize();
    normal.setXYZ(i, out.x, out.y * 0.8 + 0.35, out.z);
    // Leaves low and deep in the crown sit in its own shade.
    colour.fill(0.5 + 0.5 * Math.max(0, Math.min(1, out.y * 0.6 + 0.6)), i * 3, i * 3 + 3);
  }
  plane.setAttribute('color', new BufferAttribute(colour, 3));
  return plane;
}

/** Blades cut as single tapering triangles: [root, tip, width at the root, light at the root]. */
function blades(cuts: readonly (readonly [Vector3, Vector3, number, number])[]): BufferGeometry {
  const [position, normal, colour]: number[][] = [[], [], []];
  for (const [root, tip, width, light] of cuts) {
    const along = tip.clone().sub(root).normalize();
    const side = new Vector3(-along.z, 0, along.x);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize().multiplyScalar(width / 2);
    const up = along.clone().multiplyScalar(-along.y).add(UP).normalize();
    for (const [p, l] of [[root.clone().sub(side), light], [root.clone().add(side), light], [tip, 1]] as const) {
      position.push(p.x, p.y, p.z);
      normal.push(up.x, Math.max(0.5, up.y), up.z);
      colour.push(l, l, l);
    }
  }
  const g = new BufferGeometry();
  for (const [name, values, size] of [['position', position, 3], ['normal', normal, 3], ['color', colour, 3]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
  return g;
}

/** A few plants of a field crop: a tuft of leaning blades, and for mustard stems with a head of small flowers. */
function crop(rng: Rng, flowers: boolean): Crop {
  const cuts = Array.from({ length: flowers ? 16 : 24 }, (): [Vector3, Vector3, number, number] => {
    const root = new Vector3(range(rng, -0.5, 0.5), 0, range(rng, -0.5, 0.5));
    const tall = flowers ? range(rng, 0.35, 0.95) : range(rng, 0.6, 1);
    return [root, new Vector3(root.x + range(rng, -0.3, 0.3), tall, root.z + range(rng, -0.3, 0.3)), flowers ? 0.07 : 0.06, 0.45];
  });
  const heads = Array.from({ length: 9 }, () => card(new Vector3(range(rng, -0.45, 0.45), range(rng, 0.74, 1), range(rng, -0.45, 0.45)), new Vector3(0, 0.3, 0), 0.2, rng));
  return { leaves: blades(cuts), blooms: flowers ? mergeGeometries(heads) : null };
}
