// A building's four walls as "faces" with a local frame (u along the wall, y up,
// out away from it), so facade pieces can be placed without per-side maths.
import { Color, Euler, Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import { AGRA_HOUSES } from './agra/districts';
import type { Batcher } from './batch';
import { BUILDINGS, type BuildingSpec } from './layout';
import type { MaterialKey } from './materials';
import { UNIT_BOX } from './shapes';

/** street = main bazaar street, lane = cross lane, alley = 2 m gap, outer = faces the city edge. */
export type FaceKind = 'street' | 'lane' | 'alley' | 'outer';

export interface Face {
  readonly building: BuildingSpec;
  /** Wall centre at ground level. */
  readonly origin: Vector3;
  readonly normal: Vector3;
  /** Unit vector along the wall, to the right when looking at it from outside. */
  readonly along: Vector3;
  readonly width: number;
  readonly kind: FaceKind;
}

export function buildingFaces(b: BuildingSpec): Face[] {
  const sides: Array<[nx: number, nz: number, width: number]> = [
    [1, 0, b.d], [-1, 0, b.d], [0, 1, b.w], [0, -1, b.w],
  ];
  return sides.map(([nx, nz, width]) => {
    const normal = new Vector3(nx, 0, nz);
    const origin = new Vector3(b.x + (nx * b.w) / 2, 0, b.z + (nz * b.d) / 2);
    return {
      building: b, origin, normal, width,
      along: new Vector3(nz, 0, -nx),
      kind: classify(gapInFront(b, nx, nz)),
    };
  });
}

function classify(gap: number): FaceKind {
  if (gap === Infinity) return 'outer';
  if (gap >= 7) return 'street';
  return gap > 2.5 ? 'lane' : 'alley';
}

/** Open distance from this wall to the next building it faces. */
function gapInFront(b: BuildingSpec, nx: number, nz: number): number {
  let best = Infinity;
  for (const o of [...BUILDINGS, ...AGRA_HOUSES]) {
    if (o === b) continue;
    if (nx !== 0) {
      const overlaps = Math.abs(o.z - b.z) < (o.d + b.d) / 2;
      const gap = nx * (o.x - b.x) - (o.w + b.w) / 2;
      if (overlaps && gap >= 0) best = Math.min(best, gap);
    } else {
      const overlaps = Math.abs(o.x - b.x) < (o.w + b.w) / 2;
      const gap = nz * (o.z - b.z) - (o.d + b.d) / 2;
      if (overlaps && gap >= 0) best = Math.min(best, gap);
    }
  }
  return best;
}

export interface FacePlacement {
  u: number;
  y: number;
  /** Distance in front of the wall. */
  out: number;
  scale?: [number, number, number];
  /** Tilt around the wall's horizontal axis (positive tips the top outward). */
  tilt?: number;
}

/** Places pieces in a face's local frame and hands them to the batcher. */
export class FacePainter {
  constructor(private readonly batch: Batcher, readonly face: Face) {}

  matrix({ u, y, out, scale = [1, 1, 1], tilt = 0 }: FacePlacement): Matrix4 {
    const { origin, normal, along } = this.face;
    const position = origin.clone().addScaledVector(along, u).addScaledVector(normal, out).setY(y);
    const angle = Math.atan2(normal.x, normal.z);
    const rotation = new Quaternion().setFromEuler(new Euler(tilt, angle, 0, 'YXZ'));
    return new Matrix4().compose(position, rotation, new Vector3(...scale));
  }

  /** Box with its back face `out` metres from the wall, bottom at `y`, centred on `u`. */
  box(key: MaterialKey, u: number, y: number, out: number, size: [w: number, h: number, d: number], color: Color): void {
    this.add(key, UNIT_BOX, { u, y, out: out + size[2] / 2, scale: size }, color, true);
  }

  add(key: MaterialKey, geometry: BufferGeometry, at: FacePlacement, color: Color, worldUV = false): void {
    this.batch.add(key, geometry, this.matrix(at), { color, worldUV });
  }

  /** A piece at a matrix the caller has worked out, for turns `matrix` does not cover. */
  place(key: MaterialKey, geometry: BufferGeometry, at: Matrix4, color: Color): void {
    this.batch.add(key, geometry, at, { color });
  }
}
