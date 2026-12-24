// Where the walkable city ends, in things you can see: garden walls and the backs of tall houses (edgeRuns.ts), thorn
// fences on mud banks round the fields, a toll post, ravines where the rains have cut the river cliff, and the river
// itself. The unseen walls that keep a climber in stand inside or behind these, never on open ground.
import { BufferAttribute, BufferGeometry, Color, ConeGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { colour } from '../fortKit';
import type { Vec2 } from '../layout';
import { createRng, range } from '../rand';
import { STONE, type CityKit } from './cityKit';
import { GUARD, addEdgeRuns, wallEnd } from './edgeRuns';
import { gateLeaves, greatGate, octTower, type GateSpec } from './gateworks';
import { noise } from './noise';
import { CITY, OLD_GATE } from './sites';
import { builtUp } from './suburbs';
import { tollGate } from './tollgate';
import type { TreeSpec } from './trees';

const [EAST, SOUTH, WEST, NORTH] = CITY;
/** The road north out of the city, through a gate that is shut at this hour. */
const NORTH_ROAD = { from: -62, to: -54 } as const;
/** The Fatehpur road, west between the inn and the fields, stopped by the toll post (tollgate.ts). */
const WEST_ROAD = { from: -47, to: -36 } as const;
/** South of the city the walls give way to ravines east of this line. */
const RAVINE_FROM = -64;
/** The thorn fences as the farmers laid them, bending round whatever was there first. */
const FENCES: readonly (readonly Vec2[])[] = [
  [[66, -128.4], [73, -127], [80, -128.6], [88, -127.4], [95, -128.8], [101, -126]],
  [[101, -126], [103, -118], [101.4, -110], [103.6, -102], [102.2, -94], [100, -86], [101.2, -78], [103.4, -70], [101.6, -62], [100, -54], [100, -47.4]],
  [[100, -35.6], [100.4, -29], [102.8, -22], [103.6, -14], [101.6, -6], [100.2, 2], [102, 10], [103.4, 18], [101, 26], [99.4, 32], [99, 38]],
];

export function addEdges(kit: CityKit): void {
  oldGate(kit);
  northGate(kit);
  addEdgeRuns(kit);
  FENCES.forEach((points, i) => thornFence(kit, points, i));
  tollGate(kit, WEST, WEST_ROAD.from, WEST_ROAD.to);
  wallEnd(kit, 66, -127.6, 3.8);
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

function northGate(kit: CityKit): void {
  greatGate(kit, NORTH_GATE);
  gateLeaves(kit, NORTH_GATE, true);
  kit.collide([NORTH_ROAD.from, 0, NORTH + 1.6, NORTH_ROAD.to, GUARD, NORTH + 3], 'bounds');
  // Over the roofs of the houses either side there was a way round that wall: from the top of the gate up it meets theirs.
  for (const x of [NORTH_ROAD.from - 0.8, NORTH_ROAD.to]) kit.collide([x, 9, NORTH - 1.6, x + 0.8, GUARD, NORTH + 3], 'bounds');
  octTower(kit, 'river-tower', -187, NORTH, 3, 8.5, STONE.red);
}

const THORN = new ConeGeometry(0.05, 1, 3, 1).translate(0, 0.5, 0);
const THORN_TONES = ['#8a7455', '#9c8562', '#75614a', '#6d6242'].map((c) => new Color(c));

/** Cut acacia piled on a bank of earth, the common fence of these fields. */
function thornFence(kit: CityKit, points: readonly Vec2[], seed: number): void {
  const rng = createRng(seed + 900);
  for (let i = 1; i < points.length; i++) {
    const [[ax, az], [bx, bz]] = [points[i - 1], points[i]];
    earthBank(kit, [ax, az], [bx, bz], 1.0, 3.4, 4);
    // Solid in short boxes, so what stops you follows the bend: the bank's near edge, the thorns, and the air above.
    const length = Math.hypot(bx - ax, bz - az);
    const parts = Math.ceil(length / 2.2);
    for (let k = 0; k < parts; k++) {
      const [x, z] = [ax + ((bx - ax) * (k + 0.5)) / parts, az + ((bz - az) * (k + 0.5)) / parts];
      const [hx, hz] = [Math.abs(bx - ax) / parts / 2 + 0.05, Math.abs(bz - az) / parts / 2 + 0.05];
      kit.collide([x - hx - 0.9, 0, z - hz - 0.9, x + hx + 0.9, 0.44, z + hz + 0.9], 'thorn-fence');
      kit.collide([x - hx - 0.3, 0, z - hz - 0.3, x + hx + 0.3, 3, z + hz + 0.3], 'thorn-fence');
      kit.collide([x - hx - 0.3, 3, z - hz - 0.3, x + hx + 0.3, GUARD, z + hz + 0.3], 'bounds');
    }
    kit.deco((batch) => {
      for (let d = 0; d < length; d += 0.2) {
        const lean = new Quaternion().setFromEuler(new Euler(range(rng, -1.2, 1.2), rng() * 6, range(rng, -1.2, 1.2)));
        const [x, z] = [ax + ((bx - ax) * d) / length, az + ((bz - az) * d) / length];
        const at = new Matrix4().compose(new Vector3(x + range(rng, -0.6, 0.6), range(rng, 0.7, 1.3), z + range(rng, -0.6, 0.6)), lean, new Vector3(1.3, range(rng, 1.3, 2.5), 1.3));
        batch.add('plain', THORN, at, { color: THORN_TONES[Math.floor(rng() * THORN_TONES.length)] });
      }
    });
  }
}

/** A ridge of earth with a rough crest between two ground points, `h` high and `w` thick. */
function earthBank(kit: CityKit, [ax, az]: readonly [number, number], [bx, bz]: readonly [number, number], h: number, w: number, step: number): void {
  const length = Math.hypot(bx - ax, bz - az);
  const n = Math.max(2, Math.round(length / step));
  const [dx, dz] = [(bx - ax) / length, (bz - az) / length];
  const profile = [[-0.5, -0.3], [-0.34, 0.45], [-0.16, 0.92], [0.04, 1], [0.26, 0.7], [0.5, -0.3]] as const;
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

/** Behind the ravines, the toll bar and the last of the bank, high enough that no jump from a roof clears it. */
function unseen(kit: CityKit): void {
  kit.collide([EAST - 30, 0, SOUTH - 4, RAVINE_FROM, GUARD, SOUTH - 2.4], 'bounds');
  kit.solid([RAVINE_FROM - 0.4, 0, SOUTH - 4, RAVINE_FROM + 0.4, 4, -122.8], 'plaster', '#d2b184', { tag: 'garden-wall', grime: 1 });
  kit.collide([RAVINE_FROM - 0.4, 4, SOUTH - 4, RAVINE_FROM + 0.8, GUARD, -122.8], 'bounds');
  kit.collide([EAST - 6, 0, NORTH + 1.6, -157, GUARD, NORTH + 3], 'bounds');
  kit.collide([WEST + 1, 0, WEST_ROAD.from - 1, WEST + 3, GUARD, WEST_ROAD.to + 1], 'bounds');
}

/** Orchards beyond the fields and the walls, and an avenue up the north road, so the city does not end in bare plain. */
export function edgeTrees(): TreeSpec[] {
  const rng = createRng(1657);
  const trees: TreeSpec[] = [];
  const grove = (count: number, x0: number, x1: number, z0: number, z1: number, tall: number): void => {
    for (let i = 0; i < count; i++) {
      const [x, z] = [range(rng, x0, x1), range(rng, z0, z1)];
      if (builtUp(x, z) < 0.6) trees.push({ species: rng() < 0.12 ? 'palm' : 'neem', x, z, h: tall * range(rng, 0.75, 1.2) });
    }
  };
  grove(16, 30, 112, NORTH + 20, NORTH + 48, 9);
  grove(24, WEST + 9, WEST + 46, SOUTH, NORTH, 8);
  grove(16, 40, WEST + 6, SOUTH - 34, SOUTH - 8, 8);
  grove(12, -200, RAVINE_FROM, SOUTH - 44, SOUTH - 24, 7);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) trees.push({ species: 'neem', x: NORTH_GATE.x + s * 6, z: NORTH + 18 + i * 9, h: 10 });
  return trees;
}
