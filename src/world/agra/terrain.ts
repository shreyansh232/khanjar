// The land itself: one mesh, fine along the river and coarse elsewhere, flat at y = 0 where the city stands and shaped
// by the river's own arithmetic at the banks. Colour says what it is: street dust, pale strand, wet mud, and outside the
// walls the greens and straws of farmland, on out to where the haze closes.
import { BufferAttribute, BufferGeometry, Color, Mesh, type Material } from 'three';
import { letGoOfLooks, packed } from '../lean';
import { CITY, NEAR_BANK } from './sites';
import { noise } from './noise';
import { bankHeight, bankX, inland } from './river';
import { builtUp } from './suburbs';

const DUST = new Color('#d8a878');
const PALE_DUST = new Color('#e2bd92');
const SAND = new Color('#e3cfa6');
const MUD = new Color('#8d7253');
const GREEN = new Color('#8f9355');
const STUBBLE = new Color('#c9ad6a');

/** Grid lines: [from, to, step]. */
const X_BANDS = [[-900, -620, 40], [-620, -330, 29], [-330, -166, 2], [-166, 240, 14], [240, 800, 56]] as const;
const Z_BANDS = [[-820, -380, 44], [-380, -230, 15], [-230, -56, 3], [-56, 320, 16], [320, 720, 40]] as const;

/** Grid lines through a run of bands. */
export function lines(bands: readonly (readonly [number, number, number])[]): number[] {
  const out: number[] = [];
  for (const [from, to, step] of bands) for (let v = from; v < to - 1e-6; v += step) out.push(v);
  out.push(bands[bands.length - 1][1]);
  return out;
}

function groundColour(x: number, z: number): Color {
  const d = inland(x, z);
  const farSide = x < bankX(NEAR_BANK, z) - 20;
  const n = noise(x, z, 26) * 0.6 + noise(x, z, 7) * 0.4;
  if (d < 1.5) return MUD.clone().lerp(SAND, Math.min(1, Math.max(0, (d + 0.5) / 2)));
  const strand = Math.max(0, 1 - (d - 1.5) / (farSide ? 14 : 24));
  const outside = farSide || x > CITY[2] + 2 || z < CITY[1] - 2 || z > CITY[3] + 2;
  // Far off, whole fields run together into bands of green and straw.
  const land = outside ? GREEN.clone().lerp(STUBBLE, Math.min(1, n * 0.6 + noise(x + 300, z, 90) * 0.7)) : DUST.clone().lerp(PALE_DUST, n);
  if (outside) land.lerp(DUST, builtUp(x, z) * 0.9);
  return land.lerp(SAND, Math.min(1, strand * 1.5)).multiplyScalar(0.92 + n * 0.14);
}

export function terrainMesh(material: Material): Mesh {
  const [xs, zs] = [lines(X_BANDS), lines(Z_BANDS)];
  const position = new Float32Array(xs.length * zs.length * 3);
  const colour = new Float32Array(position.length);
  const uv = new Float32Array(xs.length * zs.length * 2);
  zs.forEach((z, j) => xs.forEach((x, i) => {
    const k = j * xs.length + i;
    position.set([x, bankHeight(x, z), z], k * 3);
    colour.set(groundColour(x, z).toArray(), k * 3);
    uv.set([x, z], k * 2);
  }));
  const index: number[] = [];
  for (let j = 0; j + 1 < zs.length; j++) {
    for (let i = 0; i + 1 < xs.length; i++) {
      const a = j * xs.length + i;
      const b = a + xs.length;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('color', new BufferAttribute(colour, 3));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // Packed as the plots are, so that one program draws all their dirt.
  const mesh = new Mesh(letGoOfLooks(packed(geometry)), material);
  mesh.name = 'world:terrain';
  mesh.receiveShadow = true;
  return mesh;
}
