// River craft: the broad lighters that carried stone, salt and grain to Agra (Mundy), high at the stern with a thatched
// cabin and one great square sail, and the flat ferries and dugouts among them. Hulls are lofted; decks can be stood on.
import { BufferAttribute, BufferGeometry, Matrix4, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { place } from '../batch';
import { colour, cs } from '../fortKit';
import { createRng, range } from '../rand';
import { UNIT_BOX, UNIT_CYLINDER } from '../shapes';
import { WATER_LEVEL } from './river';
import type { CityKit } from './cityKit';

export interface BoatSpec {
  readonly kind: 'lighter' | 'ferry' | 'dugout';
  readonly x: number;
  readonly z: number;
  /** Bow toward +Z (0) or -Z (1): boats lie along the bank, with or against the stream. */
  readonly turned?: boolean;
  readonly sail?: boolean;
}

interface Hull {
  readonly length: number;
  readonly beam: number;
  /** Gunwale height amidships and how much the ends rise above it. */
  readonly side: number;
  readonly bow: number;
  readonly stern: number;
}
const HULLS: Record<BoatSpec['kind'], Hull> = {
  lighter: { length: 15, beam: 4.6, side: 1.25, bow: 0.9, stern: 2.2 },
  ferry: { length: 9, beam: 2.8, side: 0.75, bow: 0.55, stern: 0.6 },
  dugout: { length: 5.6, beam: 0.95, side: 0.4, bow: 0.28, stern: 0.25 },
};
const DECK_DROP = 0.35;

/** Half the beam at `t` along the hull (-1 stern, 1 bow), and the height of its gunwale there. */
const halfBeam = (h: Hull, t: number): number => (h.beam / 2) * Math.pow(1 - Math.pow(Math.abs(t), 2.3), 0.72);
const sheer = (h: Hull, t: number): number => h.side + (t > 0 ? h.bow : h.stern) * Math.pow(Math.abs(t), 2.4);

/** Outer skin of a hull along Z, bow at +Z, waterline at y = 0. */
function hullGeometry(h: Hull): BufferGeometry {
  const [stations, ribs] = [14, 7];
  const points: number[] = [];
  const uv: number[] = [];
  for (let i = 0; i <= stations; i++) {
    const t = (i / stations) * 2 - 1;
    const half = halfBeam(h, t);
    for (let j = 0; j < ribs; j++) {
      const s = (j / (ribs - 1)) * 2 - 1;
      const y = -0.5 * (1 - Math.pow(Math.abs(s), 2.2)) * (1 - Math.abs(t) * 0.7) + sheer(h, t) * Math.pow(Math.abs(s), 2.2);
      points.push(half * Math.sign(s) * Math.pow(Math.abs(s), 0.7), y, (t * h.length) / 2);
      uv.push(((t + 1) * h.length) / 4, s * h.beam * 0.5);
    }
  }
  const index: number[] = [];
  for (let i = 0; i < stations; i++) for (let j = 0; j + 1 < ribs; j++) {
    const a = i * ribs + j;
    index.push(a, a + ribs, a + 1, a + 1, a + ribs, a + ribs + 1, a, a + 1, a + ribs, a + 1, a + ribs + 1, a + ribs);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

const SHAPES = Object.fromEntries(Object.entries(HULLS).map(([k, h]) => [k, hullGeometry(h)])) as Record<BoatSpec['kind'], BufferGeometry>;

/** A square of cloth bellied by the wind. */
function sailGeometry(): BufferGeometry {
  const g = new PlaneGeometry(1, 1, 6, 6);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.16 * Math.cos(p.getX(i) * Math.PI) * Math.cos(p.getY(i) * Math.PI * 0.9));
  g.computeVertexNormals();
  return g;
}
const SAIL = sailGeometry();

export function addBoat(kit: CityKit, b: BoatSpec): void {
  const h = HULLS[b.kind];
  const base = place(b.x, WATER_LEVEL - 0.05, b.z, b.turned ? Math.PI : 0);
  const rng = createRng(Math.round(b.x * 31 + b.z * 17) >>> 0);
  const deck = WATER_LEVEL + h.side - DECK_DROP;
  const tar = colour(['#7a5a40', '#6b4d36', '#86664a'][Math.abs(Math.round(b.z)) % 3]);
  kit.deco((batch) => {
    batch.add('wood', SHAPES[b.kind], base, { color: tar });
    // A thick rail along each gunwale, laid in short straight lengths, and ribs showing inside below it.
    const N = 12;
    for (const s of [-1, 1]) for (let i = 0; i < N; i++) {
      const [t0, t1] = [i, i + 1].map((k) => (k / N) * 1.94 - 0.97);
      const [from, to] = [t0, t1].map((t) => new Vector3(s * halfBeam(h, t), sheer(h, t), (t * h.length) / 2));
      const run = to.clone().sub(from);
      const lie = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), run.clone().normalize());
      const rail = new Matrix4().compose(from.add(to).multiplyScalar(0.5), lie, new Vector3(0.13, 0.12, run.length() + 0.08));
      batch.add('wood', UNIT_BOX, base.clone().multiply(rail), { color: colour('#4e3a2a') });
      if (i % 2) batch.add('wood', UNIT_BOX, base.clone().multiply(place(s * (halfBeam(h, t0) - 0.09), sheer(h, t0) - DECK_DROP - 0.1, (t0 * h.length) / 2, 0, 0.09, DECK_DROP + 0.06, 0.12)), { color: colour('#5d4633') });
    }
  });
  // Decks step in with the hull, so nobody stands on air beside the bow.
  for (const [share, z0, z1] of [[0.86, -0.34, 0.34], [0.62, -0.42, -0.34], [0.62, 0.34, 0.42]] as const) {
    const flip = b.turned ? -1 : 1;
    const [za, zb] = [b.z + flip * z0 * h.length, b.z + flip * z1 * h.length];
    const [x0, x1, low, high] = [b.x - (h.beam * share) / 2, b.x + (h.beam * share) / 2, Math.min(za, zb), Math.max(za, zb)];
    kit.collide([x0, 0, low, x1, deck, high], 'boat');
    kit.skin([x0, deck - 0.07, low, x1, deck, high], 'wood', '#a5835f');
  }
  if (b.kind === 'lighter') rigging(kit, b, h, base, deck, rng);
  if (b.kind === 'ferry') cargo(kit, b.x, deck, b.z, rng, 3);
}

function rigging(kit: CityKit, b: BoatSpec, h: Hull, base: Matrix4, deck: number, rng: () => number): void {
  const flip = b.turned ? -1 : 1;
  const cabin = b.z - flip * h.length * 0.25;
  // Cabin of bamboo and thatch, its roof a barrel of reeds.
  kit.solid(cs(b.x, deck, cabin, 2.9, 1.5, 4), 'wood', '#b79a6c', { tag: 'boat-cabin' });
  kit.deco((batch) => {
    const roof = place(b.x, deck + 1.45, cabin, 0).multiply(new Matrix4().makeRotationX(Math.PI / 2)).multiply(place(0, -2.2, 0, 0, 3.4, 4.4, 1.5));
    batch.add('thatch', UNIT_CYLINDER, roof, { color: colour('#b39a62') });
    const mast = base.clone().multiply(place(0, 0.4, h.length * 0.12));
    batch.add('wood', UNIT_CYLINDER, mast.clone().multiply(place(0, 0, 0, 0, 0.22, 9.5, 0.22)), { color: colour('#8a6a4c') });
    batch.add('wood', UNIT_BOX, mast.clone().multiply(place(0, b.sail ? 8.4 : 3.2, 0.15, 0, 6.2, 0.14, 0.14)), { color: colour('#8a6a4c') });
    if (b.sail) {
      batch.add('cloth', SAIL, mast.clone().multiply(place(0, 5.6, 0.3, 0, 5.8, 5.4, 5.4)), { color: colour('#d9c6a0') });
      batch.add('cloth', SAIL, mast.clone().multiply(place(-1.2, 6.2, 0.34, 0, 1.5, 1.3, 5.4)), { color: colour('#b08a5c') });
    } else {
      batch.add('cloth', UNIT_CYLINDER, mast.clone().multiply(place(-2.9, 3.35, 0.15)).multiply(new Matrix4().makeRotationZ(-Math.PI / 2)).multiply(place(0, 0, 0, 0, 0.4, 5.8, 0.4)), { color: colour('#cdb98f') });
    }
    // Steering oar over the stern.
    const oar = base.clone().multiply(place(0.5, 1.9, -h.length * 0.46)).multiply(new Matrix4().makeRotationX(0.62));
    batch.add('wood', UNIT_BOX, oar.clone().multiply(place(0, -2.6, 0, 0, 0.12, 5, 0.12)), { color: colour('#8a6a4c') });
    batch.add('wood', UNIT_BOX, oar.multiply(place(0, -3.4, 0, 0, 0.5, 1.5, 0.06)), { color: colour('#7a5a40') });
  });
  cargo(kit, b.x, deck, b.z + flip * h.length * 0.22, rng, 5);
}

function cargo(kit: CityKit, x: number, y: number, z: number, rng: () => number, count: number): void {
  for (let i = 0; i < count; i++) {
    const s = range(rng, 0.45, 0.75);
    kit.skin(cs(x + range(rng, -0.8, 0.8), y, z + range(rng, -1.1, 1.1), s, s * 0.7, s * 1.2), 'sacking', ['#c2a77a', '#b6986a', '#a98a5c'][i % 3]);
  }
}

