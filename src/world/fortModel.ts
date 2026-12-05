// The whole fort as one list of pieces (see fortKit.ts): buildings, furniture, the hall, the yard, the
// courts and the bastions' pavilions. Built once; fortColliders.ts and fort.ts both read it.
import { BLOCKS, STAIRS } from './fortBlocks';
import { buildBlock, finishBlock, stairRun } from './fortBuild';
import { addCourt } from './fortCourt';
import { dressBlock } from './fortDress';
import { cannon, flagpole, pavilion } from './fortDetail';
import { addGarden } from './fortGarden';
import { addLife } from './fortLife';
import { addHall } from './fortHall';
import { CELL_BARS, FITTINGS_SUFFIX, Kit, type Piece } from './fortKit';
import { RAMPART, TOWERS } from './fortLayout';
import { furnishPalace } from './fortPalaceRooms';
import { furnishWard } from './fortWardRooms';
import { addRoofLife } from './fortRoofs';
import { dressWalls } from './fortWallDress';
import { decorateRooms } from './fortRoomsDecor';
import { addYard } from './fortYard';

let kit: Kit | null = null;

export function fortKit(): Kit {
  if (kit) return kit;
  const k = new Kit();
  for (const b of BLOCKS) {
    buildBlock(k, b);
    finishBlock(k, b);
    dressBlock(k, b);
  }
  for (const s of STAIRS) stairRun(k, s.dir, s.from, s.to, s.across, s.base, s.top, 0.4, 'sandstone', '#d9b48a');
  furnishWard(k);
  furnishPalace(k);
  addHall(k);
  addYard(k);
  addCourt(k);
  addGarden(k);
  addLife(k);
  decorateRooms(k);
  addRoofLife(k);
  addBastions(k);
  dressWalls(k);
  kit = k;
  return k;
}

/** Pavilions on the corner bastions; a cannon and a flag on each gate tower. */
function addBastions(k: Kit): void {
  for (const t of TOWERS) {
    if (t.pavilion) pavilion(k, t.x, RAMPART, t.z, 2.2, false);
  }
  const gate = TOWERS.filter((t) => t.id.startsWith('ft-g'));
  for (const t of gate) cannon(k, t.x + 2.0, RAMPART, t.z, true);
  for (const t of gate) flagpole(k, t.x - 1.3, RAMPART, t.z + 1.2, 4.2, '#c0392b');
}

/** The cell door's bars (vertical rods and cross bars, drawn by the mission so they can swing or vanish when unlocked). */
export function cellBars(): Piece[] {
  return fortKit().pieces.filter((p) => p.tag === CELL_BARS);
}

/** Iron studs and straps of an openable door's leaf (`tag` is e.g. 'fort-postern'), in world coordinates at the shut position, for the mission to hang on the swinging leaf. */
export function doorFittings(tag: string): Piece[] {
  return fortKit().pieces.filter((p) => p.tag === `${tag}${FITTINGS_SUFFIX}`);
}
