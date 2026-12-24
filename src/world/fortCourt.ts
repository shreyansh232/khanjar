// The ground of the fort: the paved royal road to the gate, the outer ward's paving and charbagh garden,
// the stairs to the walk, the palace courtyard with its fountain, and the shade trees.
import { place, type Batcher } from './batch';
import { slabRects, type Rect } from './fortBuild';
import { cs, colour, type Kit } from './fortKit';
import { ringOfJets, type Jet } from './fountain';
import { FORT_BOUNDS, GATE, INNER_WALL, TREES, type BoxSpec } from './fortLayout';
import { hedge, lawn } from './fortGarden';
import { addNorthStair } from './fortStair';
import { createRng, range } from './rand';
import { UNIT_BOX, UNIT_GROUND } from './shapes';

const WHITE = '#f4ede2';
const WATER = '#3f5f63';
const LAWN = '#7c8146';
const PAVING = '#f2cca4';
const TRUNK = 0.5;
/** What gives the shade, and how tall it stands (m). */
const SHADE = [['neem', 9], ['neem2', 9.5], ['mango', 7.5], ['neem2', 8.5], ['pipal', 12]] as const;
/** The road leaves the bazaar's cross lane here and runs to the gate. */
const ROAD = { from: -28, half: 3 } as const;
const GARDEN = { x: -96.5, length: 13, across: 26 } as const;
const COURT = { x0: -155, x1: -132, half: 11 } as const;
const COURT_MIDDLE = (COURT.x0 + COURT.x1) / 2;
/** Middles of the palace court's four parterre beds, from the court's own middle. */
const BEDS = [[-7.6, -6.2], [-7.6, 6.2], [7.6, -6.2], [7.6, 6.2]] as const;
/** The garden's water channels, along the fort's axis and across it; the court's likewise. All stand in a marble kerb. */
const CHANNELS = [
  { x: GARDEN.x, length: GARDEN.length + 1, width: 1.2, along: true },
  { x: GARDEN.x, length: GARDEN.across, width: 1.2, along: false },
  { x: COURT_MIDDLE, length: COURT.x1 - COURT.x0 + 6, width: 1.0, along: true },
  { x: COURT_MIDDLE, length: 2 * COURT.half - 2, width: 1.0, along: false },
] as const;
const BED = { w: 6.4, d: 6.6 } as const;
/** The square marble plinth in the garden's middle, set cornerwise. */
const PLINTH = { side: 3, height: 0.35 } as const;

export function addCourt(kit: Kit): void {
  kit.deco(addRoad);
  kit.deco(addGardenAndPaving);
  kit.deco(addPalaceCourt);
  addKerbs(kit);
  addNorthStair(kit);
  const rng = createRng(1648);
  kit.deco((batch) => {
    for (const [i, [x, z]] of TREES.entries()) {
      const [species, height] = SHADE[i % SHADE.length];
      batch.plant({ species, x, z, h: height * range(rng, 0.9, 1.1) });
    }
  });
  for (const [x, z] of TREES) kit.collide([x - TRUNK / 2, 0, z - TRUNK / 2, x + TRUNK / 2, 4, z + TRUNK / 2], 'tree');
  addFountain(kit);
}

function ground(batch: Batcher, key: 'paving' | 'plain' | 'marble' | 'dirt', cx: number, cz: number, w: number, d: number, color: string, y = 0.006): void {
  batch.add(key, UNIT_GROUND, place(cx, y, cz, 0, w, 1, d), { color: colour(color), worldUV: true });
}

const around = (cx: number, cz: number, w: number, d: number): Rect => ({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 });

/** Sheets of paving in one plane, each cut away under those that follow it: laid over one another they flicker. */
function pave(batch: Batcher, sheets: readonly (readonly [Rect, string])[]): void {
  sheets.forEach(([sheet, color], i) => {
    for (const { x0, x1, z0, z1 } of slabRects(sheet, sheets.slice(i + 1).map(([over]) => over))) {
      ground(batch, 'paving', (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, color, 0.009);
    }
  });
}

/** Sandstone paving from the bazaar to the gate, a forecourt before it, and a walk through the passage. */
function addRoad(batch: Batcher): void {
  const east = FORT_BOUNDS.east;
  ground(batch, 'paving', (ROAD.from + east) / 2, 0, ROAD.from - east, ROAD.half * 2, PAVING);
  ground(batch, 'paving', east + 6, 0, 12, 16, PAVING, 0.007);
  ground(batch, 'paving', GATE.x - 8, 0, 20, GATE.half * 2, PAVING);
}

/** Paved lanes through the ward, the plaza round the hall, the garden's surround and a worn earth stable yard. */
function addGardenAndPaving(batch: Batcher): void {
  const lane = 7.2;
  pave(batch, [
    [around((-78 + INNER_WALL.x1) / 2, 0, -78 - INNER_WALL.x1, lane), PAVING],
    [around(-113, 0, 20, 17.5), '#eebf94'],
    [around(GARDEN.x, 0, GARDEN.length + 3, GARDEN.across + 3), '#e6b88c'],
    [around(-93, 17.5, 16, 9), '#ecc49c'],
  ]);
  ground(batch, 'dirt', -93, -16, 22, 6, '#9c7650', 0.014);
  ground(batch, 'dirt', -104.5, -21.5, 7, 9, '#9c7650', 0.014);
  addGarden(batch);
}

/** Charbagh: four lawns split by water channels in marble kerbs, the long axis running from gate to hall. */
function addGarden(batch: Batcher): void {
  const { x: cx, length, across } = GARDEN;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const qx = cx + sx * (length / 4 + 0.3);
      const qz = sz * (across / 4 + 0.6);
      ground(batch, 'plain', qx, qz, length / 2 - 1.4, across / 2 - 2.4, LAWN, 0.012);
      for (const ez of [-1, 1]) hedge(batch, qx, qz + ez * (across / 4 - 1.3), length / 2 - 1.4, true, 0.4);
      lawn(batch, qx, qz, length / 2 - 1.6, across / 2 - 2.6);
    }
  }
  for (const c of CHANNELS) if (c.x === cx) water(batch, c);
  batch.add('marble', UNIT_BOX, place(cx, 0, 0, Math.PI / 4, PLINTH.side, PLINTH.height, PLINTH.side), { color: colour(WHITE) });
  batch.add('water', UNIT_BOX, place(cx, PLINTH.height, 0, Math.PI / 4, 2.4, 0.02, 2.4), { color: colour(WATER) });
}

function water(batch: Batcher, { x, length, width, along }: (typeof CHANNELS)[number]): void {
  batch.add('water', UNIT_BOX, place(x, 0.012, 0, along ? 0 : Math.PI / 2, length, 0.05, width), { color: colour(WATER) });
}

/** The marble kerbs and the plinth: all low enough to step onto, so he stands on them as they are drawn. */
function addKerbs(kit: Kit): void {
  const kerbs = [
    ...CHANNELS.flatMap(({ x, length, width, along }) => [-1, 1].map((side) => {
      // 0.175 high: just under the fountain's first step, which the court's channels run beneath.
      const out = side * (width / 2 + 0.15);
      return along ? cs(x, 0, out, length, 0.175, 0.3) : cs(x + out, 0, 0, 0.3, 0.175, length);
    })),
    ...BEDS.flatMap(([x, z]) => bedKerb(COURT_MIDDLE + x, z)),
  ];
  for (const box of kerbs) kit.solid(box, 'marble', WHITE, { tag: 'fort-kerb' });
  // Cornerwise, so its collider is a stack of boxes whose corners stand as far past its edges as the notches fall short.
  const step = ((PLINTH.side / 2) * Math.SQRT2) / 11;
  for (const odd of [1, 3, 5, 7, 9, 11]) kit.collide(cs(GARDEN.x, 0, 0, 2 * odd * step, PLINTH.height, 2 * (12 - odd) * step), 'fort-plinth');
}

/** The palace courtyard: sandstone paving inlaid with marble, corner lawns and cross channels. */
function addPalaceCourt(batch: Batcher): void {
  const { x0, x1, half } = COURT;
  ground(batch, 'marble', COURT_MIDDLE - 3, 0, x1 - x0 + 14, 2 * half + 6, '#d6c29c', 0.007);
  ground(batch, 'marble', COURT_MIDDLE, 0, 9, 9, '#f6efdf', 0.012);
  for (const [x, z] of BEDS) {
    ground(batch, 'plain', COURT_MIDDLE + x, z, BED.w, BED.d, '#4f6a34', 0.02);
    ground(batch, 'dirt', COURT_MIDDLE + x, z, BED.w - 1.6, BED.d - 1.6, '#7a5a3a', 0.025);
  }
  for (const c of CHANNELS) if (c.x === COURT_MIDDLE) water(batch, c);
}

/** The low marble kerb round a parterre bed (the planting is added in fortGarden.ts). */
function bedKerb(x: number, z: number): BoxSpec[] {
  const { w, d } = BED;
  return ([[0, -1, w + 0.5, 0.25], [0, 1, w + 0.5, 0.25], [-1, 0, 0.25, d], [1, 0, 0.25, d]] as const).map(
    ([dx, dz, sx, sz]) => cs(x + dx * (w / 2 + 0.12), 0, z + dz * (d / 2 + 0.12), sx, 0.22, sz));
}

/** The courtyard fountain: two round steps, a marble basin with a rim and water, a tiered pedestal and a spout. */
function addFountain(kit: Kit): void {
  const cx = COURT_MIDDLE;
  const ring = (d: number, y: number, h: number, mat: 'marble' | 'water' | 'plain' | 'brass', color: string, solid = true): void => {
    // The wide rings collide as circles: a square round them would stop him on air at its corners.
    const wide = solid && d > 2;
    kit.add(cs(cx, y, 0, d, h, d), mat, color, { hit: solid && !wide ? 'prop' : 'none', tag: 'fort-fountain', round: true });
    if (wide) kit.collideRound({ x: cx, z: 0, r: d / 2 }, y, y + h, 'fort-fountain');
  };
  ring(6.2, 0, 0.18, 'marble', '#efe6d4');
  ring(5.2, 0.18, 0.18, 'marble', '#f4ede2');
  ring(4.2, 0.36, 0.5, 'marble', WHITE);
  ring(4.4, 0.86, 0.1, 'marble', '#e8dcc0', false);
  ring(3.7, 0.84, 0.04, 'water', WATER, false);
  ring(0.9, 0.84, 1.1, 'marble', WHITE);
  ring(1.9, 1.9, 0.18, 'marble', WHITE, false);
  ring(1.6, 2.08, 0.1, 'water', WATER, false);
  ring(0.4, 2.0, 0.9, 'marble', WHITE, false);
  ring(0.24, 2.9, 0.08, 'brass', '#ffffff', false);
}

/** Water rising from the spout into the upper bowl, and spilling from the bowl's rim into the basin. */
export function fountainJets(): Jet[] {
  const cx = COURT_MIDDLE;
  return [...ringOfJets(6, [cx, 2.98, 0], 0.03, 0.55, 2.9, 2.18), ...ringOfJets(10, [cx, 2.1, 0], 0.95, 0.42, 0.35, 0.88, 0.2)];
}
