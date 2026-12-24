// Reusable unit geometries and Mughal profiles (pointed arch, pishtaq frame, bulbous dome).
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Path, PlaneGeometry, Shape, ShapeGeometry,
  SphereGeometry, Vector2,
} from 'three';

export const UNIT_BOX = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0); // base at y = 0
export const UNIT_PLANE = new PlaneGeometry(1, 1); // faces +Z
export const UNIT_CYLINDER = new CylinderGeometry(0.5, 0.5, 1, 10).translate(0, 0.5, 0);
/** The same, with its texture laid round it in metres. Laid by the axis each corner faces, it smears where that axis changes. */
export function roundPillar(across: number, height: number): BufferGeometry {
  const pillar = UNIT_CYLINDER.clone();
  const [normal, uv] = [pillar.getAttribute('normal'), pillar.getAttribute('uv')];
  for (let i = 0; i < uv.count; i++) {
    const end = Math.abs(normal.getY(i)) > 0.5;
    uv.setXY(i, uv.getX(i) * across * (end ? 1 : Math.PI), uv.getY(i) * (end ? across : height));
  }
  return pillar;
}
export const UNIT_SPHERE = new SphereGeometry(0.5, 12, 8);
export const UNIT_GROUND = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2); // faces +Y

/** Rise of the arch above its springing line, as a fraction of span. */
const ARCH_RISE = 0.56;
/** Edge taken off cut stone (m), so arrises catch the light. */
const EDGE = 0.012;

/**
 * Outline of a slightly pointed Mughal arch of span `w`, jambs up to `spring`, base at `y0`.
 * Each side is a circular arc whose centre sits just past the axis, so they meet in a point.
 */
export function archOutline(w: number, spring: number, y0 = 0, segments = 8): Vector2[] {
  const half = w / 2;
  const rise = ARCH_RISE * w;
  const centre = (rise * rise - half * half) / (2 * half);
  const radius = half + centre;
  const apexAngle = Math.atan2(rise, -centre);
  const left: Vector2[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = Math.PI + (apexAngle - Math.PI) * (i / segments);
    left.push(new Vector2(centre + Math.cos(a) * radius, y0 + spring + Math.sin(a) * radius));
  }
  const right = left.slice(0, -1).reverse().map((p) => new Vector2(-p.x, p.y));
  return [new Vector2(-half, y0), ...left, ...right, new Vector2(half, y0)];
}

/** Flat arch-shaped panel (doorway recess, window) facing +Z, base at y = 0. */
export function archPanel(w: number, spring: number): BufferGeometry {
  return new ShapeGeometry(new Shape(archOutline(w, spring)));
}

/**
 * Pishtaq: a rectangular stone frame with an arched opening, extruded toward +Z.
 * `border` is the frame width around the opening.
 */
export function pishtaq(w: number, spring: number, border: number, depth: number): BufferGeometry {
  const outerW = w + border * 2;
  const outerH = spring + ARCH_RISE * w + border;
  const frame = new Shape([
    new Vector2(-outerW / 2, 0), new Vector2(outerW / 2, 0),
    new Vector2(outerW / 2, outerH), new Vector2(-outerW / 2, outerH),
  ]);
  frame.holes.push(new Path(archOutline(w, spring, 0.02)));
  return new ExtrudeGeometry(frame, { depth: depth - EDGE * 2, bevelThickness: EDGE, bevelSize: EDGE, bevelOffset: -EDGE, bevelSegments: 1, curveSegments: 4 })
    .translate(0, 0, EDGE);
}

/** A shape that will stand against a wall, facing +Z, without the side nobody can ever see: nearly half of a frame. */
export function againstWall(shape: BufferGeometry): BufferGeometry {
  const flat = shape.index ? shape.toNonIndexed() : shape;
  const position = flat.getAttribute('position');
  const back = (triangle: number): boolean => [0, 1, 2].every((k) => position.getZ(triangle * 3 + k) < EDGE + 1e-4);
  const kept = Array.from({ length: position.count / 3 }, (_, i) => i).filter((i) => !back(i));
  const out = new BufferGeometry();
  for (const [name, { array, itemSize }] of Object.entries(flat.attributes) as [string, BufferAttribute][]) {
    const step = itemSize * 3;
    const values = new Float32Array(kept.length * step);
    kept.forEach((from, to) => values.set(array.subarray(from * step, (from + 1) * step) as Float32Array, to * step));
    out.setAttribute(name, new BufferAttribute(values, itemSize));
  }
  return out;
}

export function archHeight(w: number, spring: number): number {
  return spring + ARCH_RISE * w;
}

/** Bulbous dome of radius 1 sitting on y = 0, total height ~1.35 (before the finial). */
export function domeGeometry(segments = 14): BufferGeometry {
  const profile: Array<[number, number]> = [
    [0.98, 0], [1.06, 0.18], [1.08, 0.38], [1.0, 0.62], [0.8, 0.86],
    [0.52, 1.06], [0.26, 1.2], [0.08, 1.3], [0, 1.34],
  ];
  return new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), segments);
}

/**
 * A kangura merlon: unit width and height, a straight shaft that shoulders in to a pointed cap, extruded
 * 1 m toward +Z (scale z to the wall thickness). Used on every battlement so the scale agrees everywhere.
 */
export function merlonGeometry(): BufferGeometry {
  const profile: Array<[number, number]> = [
    [-0.5, 0], [0.5, 0], [0.5, 0.52], [0.36, 0.7], [0.16, 0.88], [0, 1], [-0.16, 0.88], [-0.36, 0.7], [-0.5, 0.52],
  ];
  return new ExtrudeGeometry(new Shape(profile.map(([x, y]) => new Vector2(x, y))), { depth: 1, bevelEnabled: false });
}
