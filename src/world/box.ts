// A box with its edges knocked off. Real masonry and joinery never end in a perfect line: the narrow face along each
// edge catches the light, which is most of what tells the eye that a block is solid.
import { BufferAttribute, BufferGeometry } from 'three';

/** Edge taken off (m): this share of the thinnest side, up to a limit. */
const SHARE = 0.12;
const MOST = 0.022;

/** Indices of the 24 corners (one per face at each of the 8 corners) joined into faces, edges and corner triangles. */
const INDEX = buildIndex();

/** A box of the given size standing on y = 0, centred in x and z, with rounded-looking edges. 44 triangles. */
export function dressedBox(w: number, h: number, d: number): BufferGeometry {
  const cut = Math.min(MOST, Math.min(w, h, d) * SHARE);
  const half = [w / 2, h / 2, d / 2];
  const position = new Float32Array(24 * 3);
  const normal = new Float32Array(24 * 3);
  for (let corner = 0; corner < 8; corner++) {
    for (let face = 0; face < 3; face++) {
      const v = (corner * 3 + face) * 3;
      for (let axis = 0; axis < 3; axis++) {
        const sign = corner & (1 << axis) ? 1 : -1;
        position[v + axis] = sign * (half[axis] - (axis === face ? 0 : cut)) + (axis === 1 ? h / 2 : 0);
        normal[v + axis] = axis === face ? sign : 0;
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setIndex(INDEX);
  return geometry;
}

function buildIndex(): number[] {
  const at = (corner: number, face: number): number => corner * 3 + face;
  const out: number[] = [];
  for (let axis = 0; axis < 3; axis++) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    for (const side of [0, 1]) {
      const base = side << axis;
      const ring = [base, base | (1 << u), base | (1 << u) | (1 << v), base | (1 << v)].map((c) => at(c, axis));
      if (!side) ring.reverse();
      quad(out, ring);
    }
    // The four edges that run along this axis, between the faces across u and v.
    for (const [su, sv] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const low = (su << u) | (sv << v);
      const high = low | (1 << axis);
      const ring = [at(low, u), at(low, v), at(high, v), at(high, u)];
      if (su !== sv) ring.reverse();
      quad(out, ring);
    }
  }
  for (let corner = 0; corner < 8; corner++) {
    const ring = [at(corner, 0), at(corner, 1), at(corner, 2)];
    const signs = (corner & 1) + ((corner >> 1) & 1) + ((corner >> 2) & 1);
    if (signs % 2 === 0) ring.reverse();
    out.push(...ring);
  }
  return out;
}

function quad(out: number[], [a, b, c, d]: number[]): void {
  out.push(a, b, c, a, c, d);
}
