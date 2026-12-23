// The Yamuna in December: slow, grey-green, silty at the edge. The surface is one mesh trimmed to the banks; how it
// ripples and mirrors is the shared water material (world/water.ts), set to a wide river's chop and current.
import { BufferAttribute, BufferGeometry, Mesh } from 'three';
import { waterMaterial } from '../water';
import { inland, WATER_LEVEL } from './river';
import { lines } from './terrain';

/** Grid lines [from, to, step]: close together where the banks bend near the city. */
const X = lines([[-900, -620, 20], [-620, -178, 5]]);
const Z = lines([[-240, 320, 7], [320, 720, 25]]);
/** Light the water's body gives back, linear: little in the channel, more where it runs thin over silt. */
const DEEP = [0.018, 0.034, 0.028] as const;
const SILT = [0.13, 0.1, 0.055] as const;
/** Current, metres a second: south past the fort. */
const FLOW = [-0.05, -0.4] as const;

/** The water surface, trimmed to a little under both banks; clearer and browner where it is shallow. */
function riverGeometry(): BufferGeometry {
  const [cols, rows] = [X.length, Z.length];
  const position = new Float32Array(cols * rows * 3);
  const colour = new Float32Array(cols * rows * 4);
  const uv = new Float32Array(cols * rows * 2);
  const depth = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const [x, z, k] = [X[i], Z[j], j * cols + i];
      const d = (depth[k] = -inland(x, z));
      const t = Math.min(1, Math.max(0, d / 11));
      position.set([x, WATER_LEVEL, z], k * 3);
      colour.set([...DEEP.map((c, c0) => SILT[c0] + (c - SILT[c0]) * t), 0.62 + 0.36 * Math.min(1, Math.max(0, d / 5))], k * 4);
      uv.set([x, z], k * 2);
    }
  }
  const index: number[] = [];
  for (let j = 0; j + 1 < rows; j++) {
    for (let i = 0; i + 1 < cols; i++) {
      const a = j * cols + i;
      const b = a + cols;
      if (Math.max(depth[a], depth[a + 1], depth[b], depth[b + 1]) < 0) continue;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(position.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute('color', new BufferAttribute(colour, 4));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

export async function riverMesh(): Promise<Mesh> {
  const mesh = new Mesh(riverGeometry(), await waterMaterial({ chop: 0.2, flow: FLOW, transparent: true }));
  mesh.name = 'world:river';
  mesh.receiveShadow = true;
  return mesh;
}
