// Covered ways (chhatta): a family that owned both sides of a lane built a room across it. You walk through under its
// beams, runners cross on its roof, and a long lane is no longer seen from end to end. Data first, so the houses either
// side know which stretch of wall it hides; drawing below.
import { place } from '../batch';
import { alleyWindow, jaliWindow, jharokha } from '../facade';
import { FacePainter } from '../faces';
import { colour } from '../fortKit';
import { createRng, hashSeed, pick, range } from '../rand';
import { UNIT_BOX, archHeight } from '../shapes';
import { STONE, faceOf, specOf, tint, type CityKit } from './cityKit';
import { cuspedScreen } from './forms';
import { gateLeaves, greatGate, type GateSpec } from './gateworks';
import type { Rect } from './types';

export interface CoveredWay {
  readonly id: string;
  readonly rect: Rect;
  /** Underside of its beams, and its roof. */
  readonly soffit: number;
  readonly top: number;
  readonly through: 'x' | 'z';
}

const way = (id: string, rect: Rect, top: number, through: 'x' | 'z' = 'z', soffit = 3.3): CoveredWay => ({ id, rect, soffit, top, through });

export const COVERED_WAYS: readonly CoveredWay[] = [
  // Into the mohalla from the bazaar, and over two of its lanes.
  way('cw-mohalla', [-3, -57, 3, -52.4], 6.5, 'z', 3.7), way('cw-east', [-46.2, -88, -44, -84], 6.6), way('cw-corner', [23.4, -72.5, 25.6, -68.5], 6.8),
  // By the old gate and behind the prayer hall.
  way('cw-gate', [-40.2, 49.4, -38, 53], 6.7), way('cw-hall', [18.8, 82.4, 26.2, 84.6], 6.7, 'x'), way('cw-hall2', [19.8, 105, 24.2, 107.4], 6.8, 'x'),
  way('cw-garden', [28.4, 99, 31, 103], 6.6),
  // Into the yards of the north row and the ghat street.
  way('cw-row1', [10.4, 126, 12.6, 130], 7), way('cw-row2', [-12.8, 126.6, -10.5, 130], 7.1), way('cw-row3', [-45.6, 126, -43.4, 129.6], 7.1),
  way('cw-row4', [-85.4, 126.4, -83, 130.4], 6.9), way('cw-ghat', [-137.4, 124.2, -135, 128], 6.9),
];

/** Gates the neighbours shut across their lane at night, and leave standing open by day. */
const NIGHT_GATE = { width: 4.8, depth: 1.3, height: 5.2, kiosks: 0, color: '#c9a077' } as const;
const NIGHT_GATES: readonly GateSpec[] = [
  { ...NIGHT_GATE, id: 'lane-gate-hall', x: 14.4, z: 88, through: 'z', openings: [{ at: 0, half: 1.6, soffit: 3.7 }] },
  { ...NIGHT_GATE, id: 'lane-gate-north', x: -29, z: 120.4, through: 'x', openings: [{ at: 0, half: 1.6, soffit: 3.7 }] },
];

const WALLS = ['#e8cf9d', '#e3bf9a', '#eee6d4', '#d9c39a'];

export function addCoveredWays(kit: CityKit): void {
  for (const w of COVERED_WAYS) coveredWay(kit, w);
  for (const g of NIGHT_GATES) {
    greatGate(kit, g);
    gateLeaves(kit, g, false);
  }
}

function coveredWay(kit: CityKit, { id, rect: [x0, z0, x1, z1], soffit, top, through }: CoveredWay): void {
  const rng = createRng(hashSeed(id));
  const tone = tint(pick(rng, WALLS), range(rng, 0.94, 1.03));
  kit.mass([x0, soffit, z0, x1, top, z1], 'plaster', tone, id, 0);
  const alongZ = through === 'z';
  const [span, length] = alongZ ? [x1 - x0, z1 - z0] : [z1 - z0, x1 - x0];
  // Palm trunks sawn square, a hand's breadth apart, carry the floor.
  for (let u = 0.3; u < length - 0.1; u += 0.55) kit.skin(alongZ ? [x0, soffit - 0.18, z0 + u, x1, soffit, z0 + u + 0.16] : [x0 + u, soffit - 0.18, z0, x0 + u + 0.16, soffit, z1], 'wood', '#7d5f45');
  kit.skin([x0 - (alongZ ? 0 : 0.12), top, z0 - (alongZ ? 0.12 : 0), x1 + (alongZ ? 0 : 0.12), top + 0.1, z1 + (alongZ ? 0.12 : 0)], 'sandstone', STONE.buff);
  const arch = cuspedScreen(span - 0.5, soffit - 0.35 - archHeight(span - 0.5, 0), 0.25, 0.3);
  const palette = { bodyKey: 'plaster', body: tone, trim: colour(rng() < 0.5 ? STONE.red : STONE.buff), wood: colour('#6a4e38') } as const;
  kit.deco((batch) => {
    for (const side of alongZ ? ['n', 's'] as const : ['e', 'w'] as const) {
      const p = new FacePainter(batch, faceOf(specOf(id, [x0, 0, z0, x1, top, z1]), side, 'alley'));
      const { origin, normal } = p.face;
      const front = place(origin.x - normal.x * 0.32, 0, origin.z - normal.z * 0.32, Math.atan2(normal.x, normal.z));
      batch.add('sandstone', arch.frame, front, { color: palette.trim, worldUV: true });
      batch.add('sandstone', UNIT_BOX, front.clone().multiply(place(0, soffit - 0.12, 0.3, 0, span, 0.24, 0.14)), { color: palette.trim, worldUV: true });
      if (span > 4) jharokha(p, 0, soffit + 0.55, palette);
      else (side === 'n' || side === 'e' ? jaliWindow : alleyWindow)(p, 0, soffit + 0.9, palette);
    }
  });
}
