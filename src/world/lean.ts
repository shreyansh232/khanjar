// Shapes that are put together once and only drawn from then on, in as little memory as they need: smaller numbers for
// what the eye cannot measure, and no copy left in the script once the graphics card has its own.
import { BufferAttribute, DataUtils, Float16BufferAttribute, type BufferGeometry, type TypedArray } from 'three';

/** Directions to within half a degree. */
const DIRECTION = 127;
const OPAQUE = DataUtils.toHalfFloat(1);

/** Repacks the shape's normals and colours: 12 bytes a corner instead of 24. Four numbers each, since graphics cards read whole words. */
export function packed(shape: BufferGeometry): BufferGeometry {
  shape.setAttribute('normal', new BufferAttribute(directions(shape.attributes.normal.array), 4, true));
  return shape.setAttribute('color', new Float16BufferAttribute(colours(shape.attributes.color.array), 4));
}

// Both run over some ten million corners while the player waits, hence the plain loops.

function directions(from: ArrayLike<number>): Int8Array {
  const to = new Int8Array((from.length / 3) * 4);
  for (let i = 0, j = 0; i < from.length; i += 3, j += 4) {
    for (let k = 0; k < 3; k++) {
      const n = from[i + k] * DIRECTION;
      to[j + k] = n < 0 ? n - 0.5 : n + 0.5; // the array cuts off what follows the point
    }
  }
  return to;
}

/** Half floats: as fine for dark colours as for light ones, and some trims are painted a little brighter than white. */
function colours(from: ArrayLike<number>): Uint16Array {
  const to = new Uint16Array((from.length / 3) * 4);
  for (let i = 0, j = 0; i < from.length; i += 3, j += 4) {
    // Most corners have the colour of the one before.
    const same = i > 0 && from[i] === from[i - 3] && from[i + 1] === from[i - 2] && from[i + 2] === from[i - 1];
    for (let k = 0; k < 3; k++) to[j + k] = same ? to[j + k - 4] : DataUtils.toHalfFloat(from[i + k]);
    to[j + 3] = OPAQUE;
  }
  return to;
}

/** What is read again while he plays: cameras go by the triangles round him and round a scene (player/scenery.ts, story/space.ts). */
const PLACES = new Set(['position', 'index']);

/** Lets go of how the shape looks as soon as the graphics card has it, and keeps where it is. */
export const letGoOfLooks = (shape: BufferGeometry): BufferGeometry => letGo(shape, PLACES);

/** Lets go of the whole shape as soon as the graphics card has it: only where cameras go by another that stands for it. */
export const letGoOfAll = (shape: BufferGeometry): BufferGeometry => letGo(shape, new Set());

/** Its size is worked out before that, so it can still be left out where it is not in view. */
function letGo(shape: BufferGeometry, keep: ReadonlySet<string>): BufferGeometry {
  if (!shape.boundingBox) shape.computeBoundingBox();
  if (!shape.boundingSphere) shape.computeBoundingSphere();
  for (const [name, numbers] of [...Object.entries(shape.attributes), ['index', shape.index] as const]) {
    if (numbers instanceof BufferAttribute && !keep.has(name)) numbers.onUpload(empty);
  }
  return shape;
}

/** Whether the graphics card has the shape already; only for shapes that let go of their normals. */
export const isSent = (shape: BufferGeometry): boolean => (shape.getAttribute('normal') as BufferAttribute).array.length === 0;

/** Three has the count and the kind of numbers written down elsewhere, or asks the array only for its kind. */
function empty(this: BufferAttribute): void {
  this.array = new (this.array.constructor as new (length: number) => TypedArray)(0);
}
