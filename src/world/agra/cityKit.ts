// The fort's kit (one list of pieces for what is seen and what is solid), extended with climbable masonry: a mass
// registered here gets the same rows of handholds as a bazaar house, drawn as stone courses exactly as long as they grip.
import { Color, Vector3 } from 'three';
import { place } from '../batch';
import { chhajja, type FacadePalette } from '../facade';
import { FacePainter, type Face } from '../faces';
import { Kit, colour } from '../fortKit';
import type { BoxSpec } from '../fortLayout';
import type { BuildingSpec, Vec2 } from '../layout';
import { BAND_DEPTH } from '../ledgeRows';
import { CHHAJJA_DEPTH, ledgeFace, type LedgeFace } from '../ledgeFace';
import type { MaterialKey } from '../materials';
import type { Plant } from '../plants';
import { UNIT_GROUND } from '../shapes';
import { BEAST_SIZE, type Beast, type BeastSpec } from './beasts';
import { OUTWARD, type Dir, type Rect, type Side } from './types';
import { litter } from './wear';

/** Red Fatehpur sandstone, the buff stone used for trim, lime plaster and white marble. */
export const STONE = { red: '#b0593b', deep: '#96462f', buff: '#dcb890', cream: '#ecdcbf', white: '#f6f0e4', lime: '#ead9b6' } as const;

/** Tanks and channels: green-dark over stone. */
const STILL_WATER = colour('#2f4a46');

export interface ClimbFace {
  readonly spec: BuildingSpec;
  readonly normal: Dir;
  readonly width: number;
  readonly kind: 'street' | 'lane';
}

/** Ornament for the wall between the handholds. */
export type Dressing = (p: FacePainter, face: LedgeFace, trim: string) => void;

export function specOf(id: string, [x0, , z0, x1, y1, z1]: BoxSpec): BuildingSpec {
  return { id, x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h: y1, style: 'sandstone' };
}

/** A building's wall as a frame to place facade pieces in. */
export function faceOf(b: BuildingSpec, side: Side, kind: Face['kind']): Face {
  const n = OUTWARD[side];
  return {
    building: b, kind, width: n.x !== 0 ? b.d : b.w,
    origin: new Vector3(b.x + (n.x * b.w) / 2, 0, b.z + (n.z * b.d) / 2),
    normal: new Vector3(n.x, 0, n.z),
    along: new Vector3(n.z, 0, -n.x),
  };
}

export class CityKit extends Kit {
  readonly climbs: ClimbFace[] = [];
  readonly beasts: BeastSpec[] = [];
  /** Trees and flowers inside the city. */
  readonly plants: Plant[] = [];
  /** Where the great gates stand, so that nothing is planted in front of one. */
  readonly gates: Vec2[] = [];

  /** Solid masonry from the ground up whose `sides` can be climbed and whose top is a roof. */
  climbable(id: string, box: BoxSpec, mat: MaterialKey, color: string, sides: string, trim: string = STONE.buff): void {
    this.mass(box, mat, color, id);
    for (const side of [...sides] as Side[]) this.handholds(specOf(id, box), side, trim);
  }

  /** A standing animal: solid as its body is long and wide. */
  beast(kind: Beast, x: number, z: number, yaw: number): void {
    this.beasts.push({ kind, x, z, yaw });
    litter(this, { kind, x, z, yaw });
    const [long, wide] = BEAST_SIZE[kind];
    const [c, s] = [Math.abs(Math.cos(yaw)), Math.abs(Math.sin(yaw))];
    const [hx, hz] = [(s * long + c * wide) * 0.92, (c * long + s * wide) * 0.92];
    this.collide([x - hx, 0, z - hz, x + hx, kind === 'elephant' ? 2.7 : 1.5, z + hz], 'beast');
  }

  /** Whether anything stands within `r` on a roof `y` high. */
  taken([x0, z0, x1, z1]: Rect, y: number): boolean {
    return this.pieces.some(({ box }) => box[1] >= y && box[1] < y + 0.5 && box[3] > x0 && box[0] < x1 && box[5] > z0 && box[2] < z1);
  }

  /** Tank, channel or basin filled to `y`. */
  pool([x0, z0, x1, z1]: Rect, y: number): void {
    this.deco((batch) => batch.add('water', UNIT_GROUND, place((x0 + x1) / 2, y, (z0 + z1) / 2, 0, x1 - x0, 1, z1 - z0), { color: STILL_WATER }));
  }

  /** Handholds up one side of a mass already added under the tag `spec.id`. */
  handholds(spec: BuildingSpec, side: Side, trim: string = STONE.buff, kind: ClimbFace['kind'] = 'lane', dress?: Dressing): void {
    const width = OUTWARD[side].x !== 0 ? spec.d : spec.w;
    this.climbs.push({ spec, normal: OUTWARD[side], width, kind });
    this.deco((batch) => {
      const painter = new FacePainter(batch, faceOf(spec, side, kind));
      const face = ledgeFace(spec, OUTWARD[side], width, kind);
      drawHandholds(painter, face, { trim: colour(trim) } as FacadePalette);
      dress?.(painter, face, trim);
    });
  }
}

/** The sunshade and the string courses above it. */
export function drawHandholds(p: FacePainter, face: LedgeFace, palette: FacadePalette): void {
  chhajja(p, face.rows[0].y, CHHAJJA_DEPTH[face.kind], palette);
  for (const row of face.rows) {
    if (row.shelf || row.y >= face.top - 0.2) continue;
    for (const [from, to] of row.spans) p.box('sandstone', (from + to) / 2, row.y - 0.1, 0, [to - from, 0.1, BAND_DEPTH], palette.trim);
  }
}

export const tint = (hex: string, by: number): Color => new Color(hex).multiplyScalar(by);
