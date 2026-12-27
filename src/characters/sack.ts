// A full jute sack, its long side along Z, about its own middle: drooping at both ends over whatever bears it, its neck
// gathered and tied. One mesh in one woven cloth, the same for every sack in the game.
import {
  BufferAttribute, type BufferGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter, MathUtils, Mesh,
  MeshStandardMaterial, RepeatWrapping, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shared } from './props';

export const SACK = { wide: 0.34, high: 0.27, long: 0.62 } as const;
/** From the middle of a sack lying on its side down to the ground, m. */
export const SACK_REST = 0.13;
/** How far the ends droop below the middle, and how deep the shoulder presses into the underside, m. */
const SAG = 0.05;
const DENT = 0.03;
/** The cloth over which the twine and the mouth of the sack are tinted, as shares of the cloth's own colour. */
const CLOTH = [1, 1, 1] as const;
const MOUTH = [0.88, 0.86, 0.84] as const;
const TWINE = [0.42, 0.32, 0.22] as const;
/** The jute itself, sRGB. */
const JUTE = [128, 102, 76] as const;

export function sackProp(): Mesh {
  const sack = new Mesh(shared('sack', sackGeometry), cloth());
  sack.name = 'sack';
  sack.castShadow = true;
  return sack;
}

/** How far the cloth has dropped at `z` along it, m: whatever lies against it must follow. */
export const droop = (z: number): number => SAG * (z / (SACK.long / 2)) ** 2;

function sackGeometry(): BufferGeometry {
  const end = -SACK.long / 2;
  const tie = tinted(new TorusGeometry(0.042, 0.013, 6, 14), TWINE);
  tie.translate(0, -SAG, end - 0.004);
  // The cloth beyond the tie, bunched in loose folds.
  const mouth = new SphereGeometry(0.052, 16, 10).rotateX(Math.PI / 2).scale(1.25, 1.1, 0.8);
  crinkle(mouth, 0.3);
  mouth.translate(0, -SAG, end - 0.042);
  return mergeGeometries([body(), tie, tinted(mouth, MOUTH)])!;
}

/** A ball pushed out toward a box, lumpy, pinched in folds at its neck (the −Z end) and sagging under its own weight. */
function body(): BufferGeometry {
  const geometry = new SphereGeometry(0.5, 24, 20).rotateX(Math.PI / 2);
  const at = geometry.getAttribute('position');
  const v = new Vector3();
  const squared = (c: number): number => Math.sign(c) * Math.abs(c) ** 0.7;
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i).multiplyScalar(2);
    v.set(squared(v.x), squared(v.y), squared(v.z));
    const neck = MathUtils.smoothstep(-v.z, 0.7, 1);
    const folds = 1 + 0.22 * neck * Math.sin(Math.atan2(v.y, v.x) * 7);
    const lumps = 1 + 0.06 * Math.sin(v.x * 4 + v.z * 7) * Math.sin(v.y * 3 + v.z * 3 + 1);
    const across = (1 - 0.62 * neck) * folds * lumps;
    const under = Math.max(0, -v.y);
    const x = v.x * across * SACK.wide / 2;
    const z = v.z * SACK.long / 2;
    const y = v.y * across * SACK.high / 2 - droop(z) + DENT * under * Math.exp(-((z / 0.11) ** 2));
    at.setXYZ(i, x, y, z);
  }
  geometry.computeVertexNormals();
  closeSeam(geometry);
  return tinted(geometry, CLOTH);
}

/** Gathers cloth into folds round its Z axis. */
function crinkle(geometry: BufferGeometry, depth: number): void {
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const k = 1 + depth * Math.sin(Math.atan2(at.getY(i), at.getX(i)) * 6);
    at.setXYZ(i, at.getX(i) * k, at.getY(i) * k, at.getZ(i));
  }
  geometry.computeVertexNormals();
  closeSeam(geometry);
}

/** A ball's surface meets itself along a line of doubled points: they share one normal, or the light shows the join. */
function closeSeam(geometry: BufferGeometry): void {
  const at = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const sums = new Map<string, Vector3>();
  const keys = Array.from({ length: at.count }, (_, i) => `${at.getX(i).toFixed(4)},${at.getY(i).toFixed(4)},${at.getZ(i).toFixed(4)}`);
  const n = new Vector3();
  keys.forEach((key, i) => {
    let sum = sums.get(key);
    if (!sum) sums.set(key, (sum = new Vector3()));
    sum.add(n.fromBufferAttribute(normals, i));
  });
  keys.forEach((key, i) => {
    n.copy(sums.get(key)!).normalize();
    normals.setXYZ(i, n.x, n.y, n.z);
  });
}

function tinted(geometry: BufferGeometry, rgb: readonly [number, number, number]): BufferGeometry {
  const colours = new Float32Array(geometry.getAttribute('position').count * 3);
  for (let i = 0; i < colours.length; i += 3) colours.set(rgb, i);
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  return geometry;
}

let jute: MeshStandardMaterial | null = null;
function cloth(): MeshStandardMaterial {
  if (jute) return jute;
  const map = weave();
  jute = new MeshStandardMaterial({ map, bumpMap: map, bumpScale: 2.5, vertexColors: true, roughness: 1 });
  return jute;
}

/** Coarse threads over and under one another, each rounded and a shade of its own. */
function weave(): DataTexture {
  const size = 32;
  const thread = 4;
  const data = new Uint8Array(size * size * 4);
  const shade = (n: number): number => 0.5 + 0.5 * Math.sin(n * 12.9898) * Math.cos(n * 4.1414);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [column, row] = [Math.floor(x / thread), Math.floor(y / thread)];
      const upright = (column + row) % 2 === 0;
      const across = ((upright ? x : y) % thread + 0.5) / thread;
      const round = 0.55 + 0.45 * Math.sin(Math.PI * across);
      const own = 0.86 + 0.28 * shade(upright ? column + 1 : row + 17);
      const grain = 0.94 + 0.12 * shade(x * 31 + y);
      const i = (y * size + x) * 4;
      for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, JUTE[c] * round * own * grain * 1.18);
      data[i + 3] = 255;
    }
  }
  const texture = new DataTexture(data, size, size);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  // Round it and along it: threads about 2 cm wide.
  texture.repeat.set(6, 4);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
