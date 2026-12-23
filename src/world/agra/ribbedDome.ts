// The mosque's domes: red sandstone inlaid with zigzag courses of white marble, base to crown. Built band by band so
// each course is a clean edge at any distance, in two geometries (one per stone).
import { BufferAttribute, BufferGeometry } from 'three';

/** Pear-shaped dome of base radius 1: [radius, height] from the drum up. */
const PROFILE: readonly (readonly [number, number])[] = [
  [0.96, 0], [1.05, 0.16], [1.1, 0.36], [1.1, 0.58], [1.03, 0.82], [0.89, 1.04], [0.69, 1.23], [0.46, 1.38], [0.24, 1.49], [0.08, 1.57], [0, 1.62],
];
const BANDS = 15;
const TEETH = 14;
/** Sideways steps per half tooth, and upward steps per band. */
const FINE = 2;
const RISE = 2;
/** How far a zigzag climbs, in bands. */
const AMPLITUDE = 0.9;

function pointAt(angle: number, t: number): [number, number, number] {
  const s = Math.min(1, Math.max(0, t)) * (PROFILE.length - 1);
  const i = Math.min(PROFILE.length - 2, Math.floor(s));
  const f = s - i;
  const r = PROFILE[i][0] + (PROFILE[i + 1][0] - PROFILE[i][0]) * f;
  return [Math.cos(angle) * r, PROFILE[i][1] + (PROFILE[i + 1][1] - PROFILE[i][1]) * f, Math.sin(angle) * r];
}

function geometry(points: number[]): BufferGeometry {
  const g = new BufferGeometry();
  const position = new Float32Array(points);
  g.setAttribute('position', new BufferAttribute(position, 3));
  // Shade the dome as one smooth surface: the normal of a body of revolution, near enough from the point itself.
  const normal = position.map((v, i) => (i % 3 === 1 ? (v - 0.45) * 0.9 : v));
  for (let i = 0; i < normal.length; i += 3) {
    const length = Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1;
    for (let k = 0; k < 3; k++) normal[i + k] /= length;
  }
  g.setAttribute('normal', new BufferAttribute(normal, 3));
  return g;
}

export function ribbedDome(): { red: BufferGeometry; white: BufferGeometry } {
  const sets: Record<'red' | 'white', number[]> = { red: [], white: [] };
  const columns = TEETH * 2 * FINE;
  const wave = (column: number): number => {
    const phase = (column / FINE) % 2;
    return (phase < 1 ? phase : 2 - phase) * AMPLITUDE;
  };
  for (let band = -1; band < BANDS; band++) {
    const out = Math.abs(band) % 3 === 1 ? sets.white : sets.red;
    for (let c = 0; c < columns; c++) {
      const [a0, a1] = [(c / columns) * Math.PI * 2, ((c + 1) / columns) * Math.PI * 2];
      for (let r = 0; r < RISE; r++) {
        const t = (column: number, step: number): number => (band + wave(column) + step / RISE) / BANDS;
        const [p00, p10, p01, p11] = [pointAt(a0, t(c, r)), pointAt(a1, t(c + 1, r)), pointAt(a0, t(c, r + 1)), pointAt(a1, t(c + 1, r + 1))];
        out.push(...p00, ...p01, ...p10, ...p10, ...p01, ...p11);
      }
    }
  }
  return { red: geometry(sets.red), white: geometry(sets.white) };
}
