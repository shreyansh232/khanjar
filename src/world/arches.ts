// The multifoil arch of Mughal arcades: a pointed arch whose edge is cut into scallops, with a moulded rib round the
// opening and a carved flower in each spandrel.
import { ExtrudeGeometry, LatheGeometry, Path, Shape, Vector2, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { archHeight, archOutline } from './shapes';

const FOILS = 9;
/** How far the points between scallops reach into the opening, as a share of its width. */
const CUSP = 0.045;
/** Width of the raised rib round the opening, and how far it stands out (m). */
const RIB = 0.055;
const RIB_RISE = 0.03;

/** Outline of an arch of span `w` with scallops cut into its curve; sharp points face the opening. */
export function cuspedOutline(w: number, spring: number, y0 = 0): Vector2[] {
  const curve = archOutline(w, spring, y0, (FOILS + 1) * 4);
  const centre = new Vector2(0, y0 + spring + w * 0.12);
  return curve.map((p, i) => {
    if (i === 0 || i === curve.length - 1) return p;
    const t = (i - 1) / (curve.length - 3);
    const reach = w * CUSP * (1 - Math.abs(Math.sin(FOILS * Math.PI * t)));
    return p.clone().add(centre.clone().sub(p).normalize().multiplyScalar(reach));
  });
}

export interface CuspedArch {
  readonly frame: BufferGeometry;
  readonly rib: BufferGeometry;
  /** A flower for the spandrel, facing +Z, one metre across. */
  readonly flower: BufferGeometry;
}

/**
 * An arch filling a bay `w` wide, extruded `depth` toward +Z. `tuck` is how far the frame runs in behind the
 * piers on either side; its top is flat at the crown plus `tuck`.
 */
export function cuspedArch(w: number, spring: number, tuck: number, depth: number): CuspedArch {
  const [half, top] = [w / 2 + tuck, archHeight(w, spring) + tuck];
  const frame = new Shape([new Vector2(-half, 0), new Vector2(half, 0), new Vector2(half, top), new Vector2(-half, top)]);
  frame.holes.push(new Path(cuspedOutline(w, spring, 0.02)));
  const rib = new Shape(cuspedOutline(w - 0.002, spring));
  rib.holes.push(new Path(cuspedOutline(w - RIB * 2, spring, 0.001)));
  return {
    frame: new ExtrudeGeometry(frame, { depth, bevelEnabled: false }),
    rib: new ExtrudeGeometry(rib, {
      depth: depth + RIB_RISE - 0.024, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelOffset: -0.012, bevelSegments: 1,
    }),
    flower: carvedFlower(),
  };
}

let flower: BufferGeometry | undefined;

/** Eight domed petals round a boss, in low relief. */
export function carvedFlower(): BufferGeometry {
  if (flower) return flower;
  const petal = new LatheGeometry([[0, 1], [0.35, 0.86], [0.7, 0.5], [1, 0]].map(([r, h]) => new Vector2(r, h)), 10).rotateX(Math.PI / 2);
  const parts = Array.from({ length: 8 }, (_, i) => petal.clone().scale(0.1, 0.19, 0.09).translate(0, 0.29, 0).rotateZ((i * Math.PI) / 4));
  parts.push(petal.clone().scale(0.13, 0.13, 0.14));
  flower = mergeGeometries(parts);
  return flower;
}
