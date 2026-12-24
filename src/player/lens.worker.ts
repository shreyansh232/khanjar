// Works out away from the main thread which cells some pieces of scenery fill: the pieces in, what they add to the cells out.
// It keeps nothing of either, so the city is not held in memory twice.
import type { Collider } from '../core/collision';
import { ColliderGrid } from '../core/colliderGrid';
import { besideColliders, LensCells, type Patch, type SolidTest } from './lensCells';
import { readCorners, type Shape } from './shape';

/** Told once, first of all. */
export interface CollidersToKnow {
  /** Six numbers a box: min x, y, z, max x, y, z. */
  readonly boxes: Float64Array;
}

export interface PieceToRead {
  readonly shape: Shape;
  readonly triangles: number;
  /** Number of its first triangle, counted through all the pieces. */
  readonly first: number;
}

let solid: SolidTest = () => false;
const CORNERS = new Float64Array(9);

self.onmessage = ({ data }: MessageEvent<CollidersToKnow | readonly PieceToRead[]>): void => {
  if ('boxes' in data) {
    const colliders = gridOf(data.boxes);
    solid = besideColliders((x, z, radius) => colliders.around(x, z, radius));
    return;
  }
  const patch = read(data);
  self.postMessage(patch, { transfer: Object.values(patch).map((numbers: Patch[keyof Patch]) => numbers.buffer) });
};

function read(pieces: readonly PieceToRead[]): Patch {
  const cells = new LensCells(solid);
  for (const { shape, triangles, first } of pieces) {
    for (let i = 0; i < triangles; i++) {
      readCorners(shape, i, CORNERS);
      cells.addTriangle(CORNERS, first + i);
    }
  }
  return cells.asPatch();
}

function gridOf(boxes: Float64Array): ColliderGrid {
  const grid = new ColliderGrid();
  for (let i = 0; i < boxes.length; i += 6) {
    const [x0, y0, z0, x1, y1, z1] = boxes.subarray(i, i + 6);
    // Only where it is counts here, so it is not a whole collider.
    grid.add({ box: { min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 } } } as Collider);
  }
  return grid;
}
