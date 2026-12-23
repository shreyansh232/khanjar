// Where the walkable city ends, in things you can see: garden walls to the north and south, a thorn fence on a mud bank
// to the west, ravines where the rains have cut the river cliff, and the river itself. The unseen walls that keep a
// climber in stand inside or behind these, never on open ground.
import { BufferAttribute, BufferGeometry, Color, ConeGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { colour, cs } from '../fortKit';
import { createRng, range } from '../rand';
import { STONE, tint, type CityKit } from './cityKit';
import { gateLeaves, greatGate, octTower, type GateSpec } from './gateworks';
import { noise } from './noise';
import { CITY, OLD_GATE } from './sites';
import type { TreeSpec } from './trees';

const [EAST, SOUTH, WEST, NORTH] = CITY;
const GUARD = 30;
/** The road north out of the city, through a gate that is shut at this hour. */
const NORTH_ROAD = { from: -62, to: -54 } as const;
/** The Fatehpur road, west between the inn and the fields, stopped by a toll bar and loaded carts. */
export const WEST_ROAD = { from: -47, to: -36 } as const;
/** South of the city the walls give way to ravines east of this line. */
const RAVINE_FROM = -64;

export function addEdges(kit: CityKit): void {
  oldGate(kit);
  northWall(kit);
  thornFence(kit, SOUTH, WEST_ROAD.from);
  thornFence(kit, WEST_ROAD.to, NORTH);
  tollBar(kit);
  gardenWall(kit, RAVINE_FROM, WEST, SOUTH, -1, 3.6);
  ravines(kit);
  unseen(kit);
}

/** Akbar's gate, left standing in the middle of a city that outgrew it. */
const OLD: GateSpec = {
  id: 'old-gate', x: OLD_GATE.x, z: OLD_GATE.z, through: 'z', width: 12, depth: 5, height: 13,
  openings: [{ at: 0, half: OLD_GATE.half, soffit: OLD_GATE.soffit }], kiosks: 3, domes: 'stone', climb: 'ns',
};

function oldGate(kit: CityKit): void {
  greatGate(kit, OLD);
  gateLeaves(kit, OLD, false);
  for (const s of [-1, 1]) octTower(kit, `old-gate-tower${s}`, OLD_GATE.x + s * 7.4, OLD_GATE.z, 2.2, 15, STONE.red);
}

const NORTH_GATE: GateSpec = {
  id: 'north-gate', x: (NORTH_ROAD.from + NORTH_ROAD.to) / 2, z: NORTH, through: 'z', width: 8, depth: 3, height: 9,
  openings: [{ at: 0, half: 1.9, soffit: 5.6 }], kiosks: 2, domes: 'stone',
};

function northWall(kit: CityKit): void {
  gardenWall(kit, -186, NORTH_ROAD.from, NORTH, 1, 4.6);
  gardenWall(kit, NORTH_ROAD.to, WEST, NORTH, 1, 4.6);
  greatGate(kit, NORTH_GATE);
  gateLeaves(kit, NORTH_GATE, true);
  octTower(kit, 'river-tower', -187, NORTH, 3, 8.5, STONE.red);
}

/** Brick and mud wall along X, plastered long ago: piers, a sloping cap, breaks in the coping, bare patches. */
function gardenWall(kit: CityKit, x0: number, x1: number, z: number, outward: number, h: number): void {
  const rng = createRng(Math.round(x0 * 7 + z));
  const T = 0.8;
  for (let x = x0; x < x1 - 0.1;) {
    const len = Math.min(range(rng, 5, 9), x1 - x);
    const top = h + range(rng, -0.25, 0.25);
    const mid = x + len / 2;
    kit.solid(cs(mid, 0, z + (outward * T) / 2, len, top, T), 'plaster', `#${tint('#d9b98c', range(rng, 0.88, 1.04)).getHexString()}`, { tag: 'garden-wall', grime: 1 });
    kit.skin(cs(mid, top, z + (outward * T) / 2, len, 0.18, T + 0.3), 'brick', '#e8d0bc');
    kit.skin(cs(x + 0.35, 0, z - outward * 0.12, 0.7, top + 0.1, 0.3), 'brick', '#e8d0bc');
    for (let i = 0; i < 3; i++) kit.skin(cs(mid + range(rng, -0.4, 0.4) * len, range(rng, 0, h * 0.6), z - outward * 0.012, range(rng, 0.6, 2), range(rng, 0.4, 1.3), 0.03), 'brick', '#e2c6b0');
    x += len;
  }
}

const THORN = new ConeGeometry(0.05, 1, 3, 1).translate(0, 0.5, 0);
const THORN_TONES = ['#8a7455', '#9c8562', '#75614a', '#6d6242'].map((c) => new Color(c));

/** Cut acacia piled on a bank of earth, the common fence of these fields. */
function thornFence(kit: CityKit, z0: number, z1: number): void {
  const x = WEST;
  earthBank(kit, [x - 1.6, z0], [x - 1.6, z1], 1.0, 3.4, 5);
  kit.collide([x - 1.4, 0, z0, x + 2, 3.4, z1], 'thorn-fence');
  kit.collide([x - 2.4, 0, z0, x - 1.4, 0.44, z1], 'thorn-fence');
  const rng = createRng(Math.round(z0) + 900);
  kit.deco((batch) => {
    for (let z = z0; z < z1; z += 0.2) {
      const lean = new Quaternion().setFromEuler(new Euler(range(rng, -1.2, 1.2), rng() * 6, range(rng, -1.2, 1.2)));
      const length = range(rng, 1.3, 2.5);
      const at = new Matrix4().compose(new Vector3(x - range(rng, 0.4, 1.7), range(rng, 0.7, 1.3), z), lean, new Vector3(1.3, length, 1.3));
      batch.add('plain', THORN, at, { color: THORN_TONES[Math.floor(rng() * THORN_TONES.length)] });
    }
  });
}

/** Where the west road leaves: a bar across it, and a jam of loaded carts beyond waiting for the toll. */
function tollBar(kit: CityKit): void {
  const { from, to } = WEST_ROAD;
  const mid = (from + to) / 2;
  for (const z of [from + 0.6, to - 0.6]) kit.solid(cs(WEST - 1, 0, z, 0.35, 1.5, 0.35), 'wood', '#8a6a4c', { tag: 'toll' });
  kit.solid([WEST - 1.12, 0.95, from, WEST - 0.88, 1.12, to], 'wood', '#a4835e', { tag: 'toll' });
  kit.collide([WEST - 1.2, 0, from, WEST - 0.8, 1.3, to], 'toll');
  // Bales stacked as high as a cart will bear, wall to wall.
  const rng = createRng(1601);
  for (let z = from + 0.2; z < to - 0.8; z += 1.35) for (let y = 0; y < 3.2; y += 0.8) {
    kit.solid(cs(WEST + 1.6 + range(rng, -0.25, 0.25), y, z + 0.6, 1.5, 0.78, 1.3), 'cloth', ['#cbb184', '#b99a68', '#d6c39c', '#a88a5e'][Math.floor(rng() * 4)], { tag: 'bales' });
  }
  kit.solid(cs(WEST - 4.5, 0, mid + 7.6, 3, 2.5, 3), 'plaster', '#dcc196', { tag: 'toll-hut' });
  kit.skin(cs(WEST - 4.5, 2.5, mid + 7.6, 3.8, 0.3, 3.8), 'cloth', '#b39a62');
}

/** A ridge of earth with a rough crest between two ground points, `h` high and `w` thick. */
function earthBank(kit: CityKit, [ax, az]: readonly [number, number], [bx, bz]: readonly [number, number], h: number, w: number, step: number): void {
  const length = Math.hypot(bx - ax, bz - az);
  const n = Math.max(2, Math.round(length / step));
  const [dx, dz] = [(bx - ax) / length, (bz - az) / length];
  const profile = [[-0.5, -0.1], [-0.34, 0.45], [-0.16, 0.92], [0.04, 1], [0.26, 0.7], [0.5, -0.1]] as const;
  const points: number[] = [];
  for (let i = 0; i <= n; i++) {
    const [x, z] = [ax + (bx - ax) * (i / n), az + (bz - az) * (i / n)];
    profile.forEach(([s, y], k) => {
      const rough = 0.72 + noise(x + k * 9, z - k * 5, 4.5) * 0.56;
      const out = s * w * (0.85 + noise(x - k * 3, z + k * 7, 6) * 0.4);
      points.push(x - dz * out, y * h * rough, z + dx * out);
    });
  }
  const m = profile.length;
  const index: number[] = [];
  for (let i = 0; i < n; i++) for (let k = 0; k + 1 < m; k++) {
    const a = i * m + k;
    index.push(a, a + 1, a + m, a + 1, a + m + 1, a + m);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  kit.deco((batch) => batch.add('dirt', g, new Matrix4(), { color: colour('#c79a68'), worldUV: true }));
}

/** Gullies cut in the old river cliff: a broken wall of standing earth, too steep and loose to climb. */
function ravines(kit: CityKit): void {
  const rng = createRng(1660);
  let z = SOUTH;
  for (let x = RAVINE_FROM + 2; x > -208; x -= 7) {
    const next = SOUTH + range(rng, -2.5, 1.5);
    const h = range(rng, 3.8, 6);
    earthBank(kit, [x + 1.5, z - 2], [x - 8.5, next - 2], h, 7, 1.4);
    earthBank(kit, [x - 3, z - 4], [x - 5, z - 19], h * 1.15, 8, 2);
    kit.collide([x - 7.2, 0, SOUTH - 6, x + 0.2, h * 0.9, Math.min(z, next) - 1.2], 'ravine');
    z = next;
  }
}

/** Behind every visible edge, high enough that no jump from a roof clears it. */
function unseen(kit: CityKit): void {
  kit.collide([EAST - 30, 0, SOUTH - 4, WEST + 4, GUARD, SOUTH - 2.4], 'bounds');
  kit.collide([EAST - 6, 0, NORTH + 1.6, WEST + 4, GUARD, NORTH + 3], 'bounds');
  kit.collide([WEST + 1, 0, SOUTH - 4, WEST + 3, GUARD, NORTH + 3], 'bounds');
}

/** Orchards beyond the walls and an avenue up the north road, so the city does not end in bare plain. */
export function edgeTrees(): TreeSpec[] {
  const rng = createRng(1657);
  const trees: TreeSpec[] = [];
  const row = (count: number, x0: number, x1: number, z0: number, z1: number, tall: number): void => {
    for (let i = 0; i < count; i++) trees.push({ species: rng() < 0.12 ? 'palm' : 'neem', x: range(rng, x0, x1), z: range(rng, z0, z1), h: tall * range(rng, 0.75, 1.2) });
  };
  row(46, -180, 104, NORTH + 6, NORTH + 40, 9);
  row(26, WEST + 9, WEST + 46, SOUTH, NORTH, 8);
  row(30, RAVINE_FROM + 4, WEST, SOUTH - 34, SOUTH - 6, 8);
  row(12, -200, RAVINE_FROM, SOUTH - 44, SOUTH - 24, 7);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) trees.push({ species: 'neem', x: NORTH_GATE.x + s * 7, z: NORTH + 8 + i * 9, h: 10 });
  return trees;
}
