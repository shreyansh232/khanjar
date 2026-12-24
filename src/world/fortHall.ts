// The durbar hall in the middle of the outer ward: a plinth, a ring of marble columns carrying cusped
// arches and a frieze, a flat roof with corner chhatris, a throne dais — and a stair up inside to the roof.
import { place } from './batch';
import { pavilion, banner } from './fortDetail';
import { bolster, brazier, dais, rug } from './fortFurnish';
import { hangingLamp, lampStand } from './fortLamps';
import { colour, cs, type Kit } from './fortKit';
import { stairRun } from './fortBuild';
import { cuspedArch } from './arches';
import { archHeight } from './shapes';

export const HALL = { x: -112, z: 0, w: 12, d: 9, plinth: 0.88, columnTop: 6.2, roof: 0.6, column: 0.6 } as const;
const ARCH_TOP = 4.85;
/** The stair to the roof: inside the north colonnade, up through a hole in the roof. */
const ROOF_STAIR = { x0: -117.4, x1: -110.6, z0: 2.4, z1: 3.9 };

export function addHall(kit: Kit): void {
  const { x, z, w, d, plinth, columnTop, roof, column } = HALL;
  kit.solid([x - w / 2 - 2, 0, z - d / 2 - 2, x + w / 2 + 2, plinth / 2, z + d / 2 + 2], 'sandstone', '#a9553a', { tag: 'fort-hall' });
  kit.solid([x - w / 2 - 1.2, 0, z - d / 2 - 1.2, x + w / 2 + 1.2, plinth, z + d / 2 + 1.2], 'sandstone', '#a9553a', { tag: 'fort-hall' });
  kit.skin([x - w / 2 - 1.15, plinth, z - d / 2 - 1.15, x + w / 2 + 1.15, plinth + 0.01, z + d / 2 + 1.15], 'marble', '#f4ede2');
  for (const [cx, cz] of columns()) {
    kit.solid(cs(cx, plinth, cz, column, columnTop - plinth, column), 'marble', '#f4ede2', { tag: 'fort-hall' });
    kit.skin(cs(cx, plinth, cz, column + 0.2, 0.3, column + 0.2), 'marble', '#f4ede2');
    kit.skin(cs(cx, ARCH_TOP - 0.4, cz, column + 0.16, 0.25, column + 0.16), 'marble', '#f4ede2');
  }
  frieze(kit);
  const slab = { x0: x - w / 2 - 0.6, x1: x + w / 2 + 0.6, z0: z - d / 2 - 0.6, z1: z + d / 2 + 0.6 };
  const hole = ROOF_STAIR;
  const parts: Array<[number, number, number, number]> = [
    [slab.x0, slab.z0, slab.x1, hole.z0], [slab.x0, hole.z1, slab.x1, slab.z1],
    [slab.x0, hole.z0, hole.x0, hole.z1], [hole.x1, hole.z0, slab.x1, hole.z1],
  ];
  for (const [a, b, c, e] of parts) kit.mass([a, columnTop, b, c, columnTop + roof, e], 'sandstone', '#d9b48a', 'fort-hall.roof', 0);
  kit.skin([x - w / 2 - 1.1, columnTop - 0.08, z - d / 2 - 1.1, x + w / 2 + 1.1, columnTop, z + d / 2 + 1.1], 'sandstone', '#d9b48a');
  stairRun(kit, 'x', hole.x0, hole.x1, [hole.z0, hole.z1], plinth, columnTop + roof, 0.4, 'marble', '#efe6d4', 'fort-hall.stair');
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) pavilion(kit, x + sx * (w / 2 - 0.4), columnTop + roof, z + sz * (d / 2 - 0.4), 1.3, true);
  }
  furnishHall(kit);
  addArches(kit);
}

/** Column centres around the hall's edge: 5 along each long side, 4 along the short ones. */
export function columns(): Array<[number, number]> {
  const { x, z, w, d } = HALL;
  const out: Array<[number, number]> = [];
  for (let i = 0; i < 5; i++) out.push([x - w / 2 + (w * i) / 4, z - d / 2], [x - w / 2 + (w * i) / 4, z + d / 2]);
  for (let i = 1; i < 3; i++) out.push([x - w / 2, z - d / 2 + (d * i) / 3], [x + w / 2, z - d / 2 + (d * i) / 3]);
  return out;
}

/** The frieze runs as four beams over the columns, so the hall stays open below. */
function frieze(kit: Kit): void {
  const { x, z, w, d, columnTop, column } = HALL;
  const t = column;
  const beams: Array<[number, number, number, number]> = [
    [x - w / 2 - t / 2, z - d / 2 - t / 2, x + w / 2 + t / 2, z - d / 2 + t / 2],
    [x - w / 2 - t / 2, z + d / 2 - t / 2, x + w / 2 + t / 2, z + d / 2 + t / 2],
    [x - w / 2 - t / 2, z - d / 2 + t / 2, x - w / 2 + t / 2, z + d / 2 - t / 2],
    [x + w / 2 - t / 2, z - d / 2 + t / 2, x + w / 2 + t / 2, z + d / 2 - t / 2],
  ];
  for (const [a, b, c, e] of beams) kit.solid([a, ARCH_TOP, b, c, columnTop, e], 'marble', '#f4ede2', { tag: 'fort-hall' });
}

function addArches(kit: Kit): void {
  const { x, z, w, d, plinth, column } = HALL;
  const sides: Array<[[number, number], [number, number], number]> = [
    [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], 4], [[x - w / 2, z + d / 2], [x + w / 2, z + d / 2], 4],
    [[x - w / 2, z - d / 2], [x - w / 2, z + d / 2], 3], [[x + w / 2, z - d / 2], [x + w / 2, z + d / 2], 3],
  ];
  kit.deco((batch) => {
    for (const [[ax, az], [bx, bz], bays] of sides) {
      const bay = Math.hypot(bx - ax, bz - az) / bays;
      const opening = bay - column;
      const arch = cuspedArch(opening, ARCH_TOP - 0.05 - plinth - archHeight(opening, 0), 0.03, 0.2);
      const ry = Math.abs(bx - ax) > 0 ? 0 : Math.PI / 2;
      for (let i = 0; i < bays; i++) {
        const t = (i + 0.5) / bays;
        const base = place(ax + (bx - ax) * t, plinth, az + (bz - az) * t, ry).multiply(place(0, 0, -0.1));
        batch.add('marble', arch.frame, base, { color: colour('#f4ede2') });
        batch.add('marble', arch.rib, base.clone().multiply(place(0, 0, -0.03 / 2)), { color: colour('#f4ede2') });
        for (const side of [-1, 1]) {
          for (const face of [0, Math.PI]) {
            const at = place(side * (opening / 2 - 0.3), ARCH_TOP - plinth - 0.34, 0.1, face).multiply(place(0, 0, 0.095, 0, 0.42, 0.42, 0.5));
            batch.add('marble', arch.flower, base.clone().multiply(at), { color: colour('#c9785c') });
          }
        }
      }
    }
  });
}

function furnishHall(kit: Kit): void {
  const { x, z, plinth, columnTop, w } = HALL;
  kit.lift(plinth, () => {
    dais(kit, x - w / 2 + 1.7, z, 2.4, 3.6, 0.45, 'marble', '#f4ede2');
    rug(kit, x + 0.6, z - 1, 6.5, 3.2, '#7a2f2a', 0.01);
    for (const dz of [-1.6, 1.6]) bolster(kit, x + 3.2, z + dz - 1, 1, '#2c4a7a', 0.02);
    brazier(kit, x + 4.6, z - 3);
    lampStand(kit, x - 4.6, z - 3.2);
    lampStand(kit, x - 4.6, z + 3.2);
    kit.solid(cs(x - w / 2 + 1.0, 0.45, z, 0.7, 0.9, 1.0), 'wood', '#b98f66', { tag: 'fort-throne' });
  });
  hangingLamp(kit, x, z, columnTop, 1.6);
  banner(kit, x - w / 2 + 0.05, plinth + 2.2, z - 2.4, 1, 0, 1.4, 2.6, '#a3302a');
  banner(kit, x - w / 2 + 0.05, plinth + 2.2, z + 2.4, 1, 0, 1.4, 2.6, '#a3302a');
}
