// Shapes and leaf pictures of everything that grows: broad trees, palms, cypress, flowering clumps and field crops. Each
// model stands one metre high; trees.ts plants them as instances at their real size.
import { BufferAttribute, BufferGeometry, CanvasTexture, CylinderGeometry, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng, range, type Rng } from '../rand';
import type { Species } from './trees';

const UP = new Vector3(0, 1, 0);

/** A spray of small leaves on a clear ground. */
export function leafTexture(): CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable for leaves');
  const rng = createRng(77);
  for (let i = 0; i < 120; i++) {
    const r = Math.sqrt(rng()) * size * 0.44;
    const a = rng() * Math.PI * 2;
    const light = Math.round(range(rng, 130, 255));
    g.fillStyle = `rgb(${light},${light},${Math.round(light * 0.86)})`;
    g.beginPath();
    g.ellipse(size / 2 + Math.cos(a) * r, size / 2 + Math.sin(a) * r, range(rng, 4, 8), range(rng, 2, 3.4), rng() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** One full blossom, rings of petals paling outward; tinted by the plant. */
export function petalTexture(): CanvasTexture {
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

function branch(from: Vector3, to: Vector3, r0: number, r1: number): BufferGeometry {
  const axis = to.clone().sub(from);
  const g = new CylinderGeometry(r1, r0, axis.length(), 8, 1, true).translate(0, axis.length() / 2, 0);
  const uv = g.getAttribute('uv');
  // Bark is laid in metres; a grown tree is about nine times this model.
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * axis.length() * 9);
  g.setAttribute('color', new BufferAttribute(new Float32Array(uv.count * 3).fill(1), 3));
  return g.applyQuaternion(new Quaternion().setFromUnitVectors(UP, axis.clone().normalize())).translate(from.x, from.y, from.z);
}

export interface Model {
  leaves: BufferGeometry;
  wood: BufferGeometry;
  blooms?: BufferGeometry;
}

/** Crown models are 1 m high in total; instances scale them. */
function broadTree(rng: Rng, spread: number, trunk: number): Model {
  const wood = [branch(new Vector3(), new Vector3(0.02, trunk, 0), 0.034, 0.024)];
  const leaves: BufferGeometry[] = [];
  const fork = new Vector3(0.02, trunk, 0);
  const boughs = 7;
  for (let b = 0; b < boughs; b++) {
    const a = (b / boughs) * Math.PI * 2 + range(rng, -0.3, 0.3);
    const reach = b === 0 ? 0.05 : spread * range(rng, 0.5, 0.8);
    const heart = new Vector3(Math.cos(a) * reach, range(rng, 0.56, 0.74) + (b === 0 ? 0.1 : 0), Math.sin(a) * reach);
    wood.push(branch(fork, heart, 0.018, 0.006));
    const r = range(rng, 0.15, 0.2);
    for (let i = 0; i < 36; i++) {
      const dir = new Vector3(range(rng, -1, 1), range(rng, -0.8, 1), range(rng, -1, 1)).normalize();
      leaves.push(card(heart.clone().addScaledVector(dir, r * range(rng, 0.55, 1)), heart.clone().setY(heart.y - 0.06), range(rng, 0.15, 0.22), rng));
    }
  }
  return { leaves: mergeGeometries(leaves)!, wood: mergeGeometries(wood)! };
}

function palmTree(rng: Rng): Model {
  const top = new Vector3(0.05, 0.84, 0);
  const wood = [branch(new Vector3(), new Vector3(0.03, 0.45, 0), 0.022, 0.017), branch(new Vector3(0.03, 0.45, 0), top, 0.017, 0.016)];
  const leaves: BufferGeometry[] = [];
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4;
    const lift = 1 - i / 14;
    for (let s = 0; s < 5; s++) {
      const t = (s + 0.7) / 5;
      const at = new Vector3(Math.cos(a) * t * 0.24, lift * t * 0.14 - t * t * 0.12, Math.sin(a) * t * 0.24).add(top);
      const strip = card(at, top.clone().setY(top.y - 0.1), 0.075, rng);
      leaves.push(strip);
    }
  }
  return { leaves: mergeGeometries(leaves)!, wood: mergeGeometries(wood)! };
}

function cypressTree(rng: Rng): Model {
  const leaves: BufferGeometry[] = [];
  for (let i = 0; i < 120; i++) {
    const y = range(rng, 0.08, 0.98);
    const r = 0.09 * Math.sin(Math.min(1, (1.02 - y) * 1.5) * Math.PI * 0.5) * range(rng, 0.7, 1);
    const a = rng() * Math.PI * 2;
    leaves.push(card(new Vector3(Math.cos(a) * r, y, Math.sin(a) * r), new Vector3(0, y - 0.05, 0), 0.07, rng));
  }
  return { leaves: mergeGeometries(leaves)!, wood: branch(new Vector3(), new Vector3(0, 0.2, 0), 0.02, 0.018) };
}

/** A flowering clump: a low mound of leaves with blossoms on its upper side. */
function shrub(rng: Rng): Model {
  const heart = new Vector3(0, 0.3, 0);
  const on = (r: number, low: number): Vector3 => {
    const dir = new Vector3(range(rng, -1, 1), range(rng, low, 1), range(rng, -1, 1)).normalize();
    return new Vector3(dir.x * r, 0.42 + dir.y * r * 0.95, dir.z * r);
  };
  const leaves = Array.from({ length: 22 }, () => card(on(range(rng, 0.2, 0.42), -0.8), heart, 0.42, rng));
  const blooms = Array.from({ length: 11 }, () => card(on(0.5, 0.05), heart, 0.17, rng));
  return { leaves: mergeGeometries(leaves)!, wood: branch(new Vector3(), new Vector3(0, 0.3, 0), 0.03, 0.02), blooms: mergeGeometries(blooms)! };
}

/** Two or three plants of a field crop: upright blades, and for mustard a head of small flowers. */
function crop(rng: Rng, flowers: boolean): Model {
  const blades = Array.from({ length: 7 }, () => {
    const at = new Vector3(range(rng, -0.35, 0.35), range(rng, 0.3, 0.55), range(rng, -0.35, 0.35));
    return card(at, new Vector3(at.x * 0.5, 0, at.z * 0.5), 0.62, rng);
  });
  const heads = Array.from({ length: 8 }, () => card(new Vector3(range(rng, -0.4, 0.4), range(rng, 0.78, 1), range(rng, -0.4, 0.4)), new Vector3(0, 0.3, 0), 0.24, rng));
  return { leaves: mergeGeometries(blades)!, wood: branch(new Vector3(), new Vector3(0, 0.4, 0), 0.012, 0.008), blooms: flowers ? mergeGeometries(heads)! : undefined };
}

export function models(): Record<Species, Model> {
  return {
    rose: shrub(createRng(61)), marigold: shrub(createRng(67)), wheat: crop(createRng(71), false), mustard: crop(createRng(73), true),
    neem: broadTree(createRng(11), 0.36, 0.34), pipal: broadTree(createRng(23), 0.52, 0.26), palm: palmTree(createRng(31)), cypress: cypressTree(createRng(47)),
  };
}
