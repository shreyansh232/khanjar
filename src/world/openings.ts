// Which dark pieces are doorways, windows and shop fronts, and how large each is: what openingMaterial.ts needs to know
// at every corner to draw something behind it.
import { BufferAttribute, Vector3, type BufferGeometry } from 'three';

/** Thinner than this (m) from front to back, a dark piece is an opening and not a thing; smaller than this, only a mark. */
const THIN = 0.07;
const SMALLEST = 0.38;
const SIZE = new Vector3();

/** Whether a dark piece, already in its place, is the flat upright panel of an opening. */
export function isOpening(geometry: BufferGeometry): boolean {
  geometry.computeBoundingBox();
  geometry.boundingBox!.getSize(SIZE);
  const across = Math.hypot(SIZE.x, SIZE.z);
  return Math.min(SIZE.x, SIZE.z) < THIN && across >= SMALLEST && SIZE.y >= SMALLEST;
}

/** Tells the shader where in its opening each corner lies: `uv` in metres from the middle of the sill, `color` the half width, height and a lot drawn by the place. A negative lot marks a flat top. */
export function measureOpening(geometry: BufferGeometry): void {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const { min, max } = geometry.boundingBox!;
  const middle = [(min.x + max.x) / 2, (min.z + max.z) / 2];
  const half = Math.hypot(max.x - min.x, max.z - min.z) / 2;
  const place = Math.abs(Math.sin(middle[0] * 12.99 + min.y * 4.1 + middle[1] * 78.23) * 43758.5);
  const lot = 0.01 + (place - Math.floor(place)) * 0.98;
  // Only a box has a corner in the top corners of its frame.
  const flat = Array.from({ length: position.count }, (_, i) => i)
    .some((i) => position.getY(i) > max.y - 0.01 && Math.hypot(position.getX(i) - middle[0], position.getZ(i) - middle[1]) > half * 0.9);
  const uv = new Float32Array(position.count * 2);
  const color = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    // Along the wall, to the right for someone facing it from outside turned about: up × normal.
    uv[i * 2] = (position.getX(i) - middle[0]) * normal.getZ(i) - (position.getZ(i) - middle[1]) * normal.getX(i);
    uv[i * 2 + 1] = position.getY(i) - min.y;
    color.set([half, max.y - min.y, flat ? -lot : lot], i * 3);
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  geometry.setAttribute('color', new BufferAttribute(color, 3));
}
