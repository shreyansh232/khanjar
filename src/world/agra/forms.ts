// Profiles the great tombs need and the bazaar does not: a tall onion dome, a block with cut corners, a tapering tower.
import { CylinderGeometry, ExtrudeGeometry, LatheGeometry, Path, Shape, Vector2, type BufferGeometry } from 'three';
import { archHeight, archOutline } from '../shapes';

/** Onion dome of base radius 1 on y = 0, swelling to 1.12 and drawn up to a point at 2.05. */
export function onionDome(segments = 28): BufferGeometry {
  const profile: Array<[number, number]> = [
    [0.96, 0], [1.03, 0.12], [1.1, 0.32], [1.12, 0.52], [1.08, 0.76], [0.97, 1.0], [0.8, 1.23], [0.6, 1.43], [0.4, 1.6],
    [0.24, 1.73], [0.13, 1.84], [0.07, 1.95], [0, 2.05],
  ];
  return new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), segments);
}

/** Square of side 1 with its corners cut by `cut`, standing 1 high on y = 0. */
export function chamferedBlock(cut: number): BufferGeometry {
  const h = 0.5;
  const c = h - cut;
  const outline = [[-c, -h], [c, -h], [h, -c], [h, c], [c, h], [-c, h], [-h, c], [-h, -c]].map(([x, y]) => new Vector2(x, y));
  return new ExtrudeGeometry(new Shape(outline), { depth: 1, bevelEnabled: false }).rotateX(-Math.PI / 2);
}

/** Round shaft narrowing upward, 1 high, base radius 0.5. */
export const TAPER = new CylinderGeometry(0.37, 0.5, 1, 16).translate(0, 0.5, 0);
export const OCTAGON = new CylinderGeometry(0.5, 0.5, 1, 8).rotateY(Math.PI / 8).translate(0, 0.5, 0);

/** A pointed arch whose underside is scalloped into five cusps. */
function cuspedOutline(w: number, spring: number): Vector2[] {
  const foils = 5;
  const points = archOutline(w, spring, 0.02, foils * 4);
  const centre = new Vector2(0, spring + w * 0.2);
  const last = points.length - 1;
  return points.map((p, i) => {
    if (i === 0 || i === last) return p;
    const bite = w * 0.05 * Math.abs(Math.sin((foils * Math.PI * (i - 1)) / (last - 2)));
    return p.clone().add(centre.clone().sub(p).normalize().multiplyScalar(bite));
  });
}

/** A flat stone screen filling a rectangular opening round a cusped arch, with the pale line that follows its edge. */
export function cuspedScreen(w: number, spring: number, border: number, depth: number): { frame: BufferGeometry; line: BufferGeometry } {
  const [outerW, outerH] = [w + border * 2, archHeight(w, spring) + border];
  const frame = new Shape([[-outerW / 2, 0], [outerW / 2, 0], [outerW / 2, outerH], [-outerW / 2, outerH]].map(([x, y]) => new Vector2(x, y)));
  const edge = w * 0.05;
  frame.holes.push(new Path(cuspedOutline(w + edge, spring)));
  const ring = new Shape(cuspedOutline(w + edge, spring));
  ring.holes.push(new Path(cuspedOutline(w, spring)));
  return {
    frame: new ExtrudeGeometry(frame, { depth, bevelEnabled: false, curveSegments: 4 }),
    line: new ExtrudeGeometry(ring, { depth: depth + 0.02, bevelEnabled: false, curveSegments: 4 }),
  };
}
