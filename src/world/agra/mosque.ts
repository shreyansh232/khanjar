// The Congregational Mosque of 1648: a cloistered court on a high podium, the prayer hall at its west end under three
// red domes banded in zigzag white, the great gate facing the fort down a broad flight. No tall minarets: it never had
// any. It is a working place of prayer: the gates stand shut to the player, nothing on it can be climbed or taken.
import { place } from '../batch';
import { colour, cs } from '../fortKit';
import { UNIT_BOX, UNIT_CYLINDER, archHeight, archPanel, merlonGeometry } from '../shapes';
import { chhatri } from '../roofs';
import { STONE, type CityKit } from './cityKit';
import { OCTAGON, cuspedScreen } from './forms';
import { archRow, floor, steps } from './parts';
import { ribbedDome } from './ribbedDome';
import { MOSQUE, MOSQUE_AXIS as AXIS, MOSQUE_FLOOR as FLOOR } from './sites';

const [E, S, W, N] = MOSQUE;
const TAG = 'mosque';
/** Outer wall of the cloisters, above the podium. */
const CLOISTER = { top: FLOOR + 5.4, deep: 5 } as const;
/** Prayer hall: its open front (toward the court), back, ends and roof. */
const HALL = { front: -7, back: W - 1.5, half: 24, top: FLOOR + 11.5 } as const;
const PORTAL = { half: 7.2, top: FLOOR + 18.5, arch: 9.6 } as const;
const GATE = { half: 6.5, out: E - 1.6, back: E + 6, top: FLOOR + 13, arch: 5 } as const;
/** Unseen lid over the holy ground, from its walls up, so no leap from a roof lands in it. */
const LID = 40;
const LIDDED = 'bounds';

const DOME = ribbedDome();
const MERLON = merlonGeometry().translate(0, 0, -0.5);

export function addMosque(kit: CityKit): void {
  podium(kit);
  cloisters(kit);
  prayerHall(kit);
  eastGate(kit);
  court(kit);
  kit.collide([E, 0, S, W, CLOISTER.top, N], TAG);
  kit.collide([E, CLOISTER.top, S, W, LID, N], LIDDED);
  kit.collide([HALL.front, CLOISTER.top, AXIS - HALL.half, HALL.back, HALL.top, AXIS + HALL.half], TAG);
  kit.collide([GATE.out, 0, AXIS - GATE.half, GATE.back, GATE.top, AXIS + GATE.half], TAG);
  kit.collide([GATE.out, GATE.top, AXIS - GATE.half, GATE.back, LID, AXIS + GATE.half], LIDDED);
}

/** Red podium with a moulded foot and lip, lined with the small vaulted shops whose rent pays for the lamps. */
function podium(kit: CityKit): void {
  kit.skin([E, 0, S, W, FLOOR, N], 'sandstone', STONE.red, { grime: 1 });
  kit.skin([E - 0.25, 0, S - 0.25, W + 0.25, 0.5, N + 0.25], 'sandstone', STONE.deep);
  // The lip runs on under the red top, so it lies a little lower: two stones in one plane would flicker.
  kit.skin([E - 0.3, FLOOR - 0.32, S - 0.3, W + 0.3, FLOOR - 0.02, N + 0.3], 'sandstone', STONE.buff);
  const shops = { y: 0.5, bay: 3.4, open: 1.9, spring: 0.95, color: STONE.red, trim: STONE.buff } as const;
  archRow(kit, { ...shops, side: 's', line: S, from: E + 1, to: W - 1 });
  archRow(kit, { ...shops, side: 'n', line: N, from: E + 1, to: W - 1 });
  archRow(kit, { ...shops, side: 'e', line: E, from: S + 1, to: AXIS - 8.4 });
  archRow(kit, { ...shops, side: 'e', line: E, from: AXIS + 8.4, to: N - 1 });
}

/** Ranges round three sides of the court: blind panels outside, open arches within, kiosks at the corners. */
function cloisters(kit: CityKit): void {
  const { top, deep } = CLOISTER;
  for (const [x0, z0, x1, z1] of [[E, S, HALL.front, S + deep], [E, N - deep, HALL.front, N], [E, S + deep, E + deep, N - deep]] as const) {
    kit.skin([x0, FLOOR, z0, x1, top, z1], 'sandstone', STONE.red);
    kit.skin([x0 - 0.18, top - 0.55, z0 - 0.18, x1 + 0.18, top - 0.3, z1 + 0.18], 'sandstone', STONE.buff);
  }
  const outer = { y: FLOOR + 0.5, bay: 4.2, open: 2, spring: 1.9, color: STONE.red, trim: STONE.buff, shade: ['niche', 'screen'], depth: 0.16 } as const;
  archRow(kit, { ...outer, side: 's', line: S, from: E + 1, to: HALL.front });
  archRow(kit, { ...outer, side: 'n', line: N, from: E + 1, to: HALL.front });
  archRow(kit, { ...outer, side: 'e', line: E, from: S + 1, to: AXIS - 7.4 });
  archRow(kit, { ...outer, side: 'e', line: E, from: AXIS + 7.4, to: N - 1 });
  const inner = { y: FLOOR, bay: 4.2, open: 3.3, spring: 2.2, color: STONE.red, cusped: true } as const;
  archRow(kit, { ...inner, side: 'n', line: S + deep, from: E + deep, to: HALL.front });
  archRow(kit, { ...inner, side: 's', line: N - deep, from: E + deep, to: HALL.front });
  archRow(kit, { ...inner, side: 'w', line: E + deep, from: S + deep, to: N - deep });
  battlement(kit, 'x', S + 0.12, E, HALL.front, top);
  battlement(kit, 'x', N - 0.12, E, HALL.front, top);
  battlement(kit, 'z', E + 0.12, S, N, top);
  for (const x of [E, W]) for (const z of [S, N]) cornerTower(kit, x, z);
  for (let x = E + 7; x < HALL.front - 2; x += 8.4) for (const z of [S + deep / 2, N - deep / 2]) lantern(kit, x, top, z, 0.85);
}

function battlement(kit: CityKit, along: 'x' | 'z', line: number, from: number, to: number, y: number): void {
  const n = Math.round((to - from) / 0.7);
  kit.deco((batch) => {
    for (let i = 0; i < n; i++) {
      const u = from + ((to - from) * (i + 0.5)) / n;
      batch.add('sandstone', MERLON, along === 'x' ? place(u, y, line, 0, 0.55, 0.55, 0.2) : place(line, y, u, Math.PI / 2, 0.55, 0.55, 0.2), { color: colour(STONE.buff), worldUV: true });
    }
  });
}

function lantern(kit: CityKit, x: number, y: number, z: number, s: number): void {
  kit.deco((batch) => chhatri(batch, place(x, y, z, 0, s, s, s), true));
}

/** Eight-sided corner towers, rising clear of the roofs and ending in kiosks: all the "minarets" there are. */
function cornerTower(kit: CityKit, x: number, z: number): void {
  const top = x === W ? HALL.top + 4 : CLOISTER.top + 3.4;
  kit.deco((batch) => {
    batch.add('sandstone', OCTAGON, place(x, 0, z, 0, 4.6, top, 4.6), { color: colour(STONE.red), worldUV: true, grime: 0.6 });
    for (const y of [FLOOR - 0.3, CLOISTER.top - 0.5, top - 0.4]) batch.add('sandstone', OCTAGON, place(x, y, z, 0, 5.2, 0.4, 5.2), { color: colour(STONE.buff), worldUV: true });
  });
  kit.collide(cs(x, 0, z, 4.2, top, 4.2), TAG);
  kit.collide(cs(x, top, z, 4.2, LID - top, 4.2), LIDDED);
  lantern(kit, x, top, z, 1.9);
}

/** The hall: nine cusped arches, a towering portal, a screen of kiosks along its brow and three domes behind. */
function prayerHall(kit: CityKit): void {
  const { front, back, half, top } = HALL;
  kit.skin([front, FLOOR, AXIS - half, back, top, AXIS + half], 'sandstone', STONE.red);
  kit.skin([front - 0.25, top - 0.8, AXIS - half - 0.25, back + 0.25, top - 0.45, AXIS + half + 0.25], 'sandstone', STONE.buff);
  const bays = { y: FLOOR, bay: 4.1, open: 3.3, spring: 4.4, color: STONE.red, cusped: true, side: 'e', line: front, depth: 0.5 } as const;
  archRow(kit, { ...bays, from: AXIS - half + 0.4, to: AXIS - PORTAL.half - 0.2 });
  archRow(kit, { ...bays, from: AXIS + PORTAL.half + 0.2, to: AXIS + half - 0.4 });
  // White inscription band over the arches.
  for (const s of [-1, 1]) kit.skin([front - 0.12, FLOOR + 7.9, s < 0 ? AXIS - half + 0.6 : AXIS + PORTAL.half, front, FLOOR + 8.7, s < 0 ? AXIS - PORTAL.half : AXIS + half - 0.6], 'marble', STONE.white);
  portal(kit);
  blindTiers(kit);
  for (const [z, r] of [[AXIS, 6.4], [AXIS - 15.4, 4.9], [AXIS + 15.4, 4.9]] as const) dome(kit, (front + back) / 2 + 1, top, z, r);
  battlement(kit, 'z', front + 0.1, AXIS - half, AXIS + half, top);
  battlement(kit, 'z', back - 0.1, AXIS - half, AXIS + half, top);
  for (let i = 0; i <= 10; i++) if (Math.abs(i - 5) > 1) lantern(kit, front + 1.3, top, AXIS - half + 1.2 + i * ((half * 2 - 2.4) / 10), 1.15);
}

function portal(kit: CityKit): void {
  const { half, top, arch } = PORTAL;
  const x = HALL.front - 1.1;
  kit.skin([x, FLOOR, AXIS - half, HALL.front + 3, top, AXIS + half], 'sandstone', STONE.red);
  const spring = 7.2;
  kit.deco((batch) => {
    const at = place(x, FLOOR, AXIS, -Math.PI / 2);
    const screen = cuspedScreen(arch, spring, 0.5, 0.4);
    batch.add('interior', archPanel(arch, spring), at.clone().multiply(place(0, 0, 0.02)), { color: colour('#ffffff') });
    batch.add('sandstone', screen.frame, at, { color: colour(STONE.buff), worldUV: true });
    batch.add('marble', screen.line, at, { color: colour(STONE.white) });
    // The door in the shade of the vault, and the white bands that box the arch in.
    batch.add('dark', archPanel(3, 2.8), at.clone().multiply(place(0, 0, 0.04)), { color: colour('#ffffff') });
    const h = archHeight(arch, spring) + 1.6;
    for (const s of [-1, 1]) batch.add('marble', UNIT_BOX, at.clone().multiply(place(s * (arch / 2 + 1.05), 0, 0.2, 0, 0.5, h, 0.4)), { color: colour(STONE.white) });
    batch.add('marble', UNIT_BOX, at.clone().multiply(place(0, h, 0.2, 0, arch + 2.6, 0.5, 0.4)), { color: colour(STONE.white) });
    for (const s of [-1, 1]) {
      batch.add('sandstone', OCTAGON, at.clone().multiply(place(s * half, 0, 0, 0, 1.3, top - FLOOR + 2.4, 1.3)), { color: colour(STONE.buff), worldUV: true });
      batch.add('marble', OCTAGON, at.clone().multiply(place(s * half, top - FLOOR + 2.4, 0, 0, 0.9, 0.9, 0.9)), { color: colour(STONE.white) });
    }
  });
  battlement(kit, 'z', x + 0.12, AXIS - half, AXIS + half, top);
  for (let i = 0; i < 5; i++) lantern(kit, x + 1.6, top, AXIS - half + 1.8 + i * ((half * 2 - 3.6) / 4), 1.1);
}

/** Two tiers of shallow arches round the outside of the hall. */
function blindTiers(kit: CityKit): void {
  const tier = { bay: 3.9, open: 2, spring: 2.1, color: STONE.red, trim: STONE.buff, shade: ['niche', 'screen', 'niche'], depth: 0.16 } as const;
  for (const y of [FLOOR + 1, FLOOR + 5.8]) {
    archRow(kit, { ...tier, y, side: 'w', line: HALL.back, from: AXIS - HALL.half + 1, to: AXIS + HALL.half - 1 });
    archRow(kit, { ...tier, y, side: 's', line: AXIS - HALL.half, from: HALL.front + 1, to: HALL.back - 1 });
    archRow(kit, { ...tier, y, side: 'n', line: AXIS + HALL.half, from: HALL.front + 1, to: HALL.back - 1 });
  }
}

function dome(kit: CityKit, x: number, y: number, z: number, r: number): void {
  kit.deco((batch) => {
    batch.add('sandstone', UNIT_CYLINDER, place(x, y, z, 0, r * 2.02, r * 0.45, r * 2.02), { color: colour(STONE.red), worldUV: true });
    batch.add('marble', UNIT_CYLINDER, place(x, y + r * 0.4, z, 0, r * 2.12, r * 0.08, r * 2.12), { color: colour(STONE.white) });
    const at = place(x, y + r * 0.46, z, 0, r, r, r);
    batch.add('sandstone', DOME.red, at, { color: colour('#b9603f'), worldUV: true });
    batch.add('marble', DOME.white, at, { color: colour(STONE.white) });
    batch.add('marble', UNIT_CYLINDER, place(x, y + r * 2.02, z, 0, r * 0.42, r * 0.09, r * 0.42), { color: colour(STONE.white) });
    batch.add('brass', UNIT_CYLINDER, place(x, y + r * 2.08, z, 0, 0.22, r * 0.55, 0.22));
    for (const h of [0.16, 0.32]) batch.add('brass', OCTAGON, place(x, y + r * (2.08 + h), z, 0, 0.6, 0.3, 0.6));
  });
}

/** The gate toward the fort, shut, at the head of the great steps. */
function eastGate(kit: CityKit): void {
  const { half, out, back, top, arch } = GATE;
  kit.skin([out, 0, AXIS - half, back, top, AXIS + half], 'sandstone', STONE.red);
  kit.skin([out - 0.2, top - 0.7, AXIS - half - 0.2, back + 0.2, top - 0.4, AXIS + half + 0.2], 'sandstone', STONE.buff);
  const spring = 4.2;
  kit.deco((batch) => {
    for (const [x, turn] of [[out, -Math.PI / 2], [back, Math.PI / 2]] as const) {
      const at = place(x, FLOOR, AXIS, turn);
      const screen = cuspedScreen(arch, spring, 0.4, 0.4);
      batch.add('interior', archPanel(arch, spring), at.clone().multiply(place(0, 0, 0.02)), { color: colour('#ffffff') });
      batch.add('sandstone', screen.frame, at, { color: colour(STONE.buff), worldUV: true });
      batch.add('marble', screen.line, at, { color: colour(STONE.white) });
      for (const s of [-1, 1]) {
        batch.add('wood', UNIT_BOX, at.clone().multiply(place(s * 1.06, 0, 0.08, 0, 2.08, 4.4, 0.12)), { color: colour('#6b4a34'), worldUV: true });
        for (let k = 0; k < 12; k++) batch.add('brass', OCTAGON, at.clone().multiply(place(s * (0.55 + (k % 3) * 0.5), 0.6 + Math.floor(k / 3), 0.12, 0, 0.13, 0.08, 0.13)));
        batch.add('marble', UNIT_BOX, at.clone().multiply(place(s * (arch / 2 + 0.75), 0, 0.15, 0, 0.32, 8.2, 0.3)), { color: colour(STONE.white) });
      }
      batch.add('marble', UNIT_BOX, at.clone().multiply(place(0, 8.2, 0.15, 0, arch + 1.82, 0.32, 0.3)), { color: colour(STONE.white) });
    }
  });
  const niches = { bay: 2.6, open: 1.5, spring: 1.7, color: STONE.red, trim: STONE.buff, shade: 'niche', depth: 0.16, side: 'e', line: out } as const;
  for (const y of [FLOOR + 0.8, FLOOR + 5]) for (const s of [-1, 1]) archRow(kit, { ...niches, y, from: s < 0 ? AXIS - half + 0.3 : AXIS + 3.7, to: s < 0 ? AXIS - 3.7 : AXIS + half - 0.3 });
  battlement(kit, 'z', out + 0.1, AXIS - half, AXIS + half, top);
  for (let i = 0; i < 5; i++) lantern(kit, out + 1.4, top, AXIS - half + 1.5 + i * ((half * 2 - 3) / 4), 0.95);
  steps(kit, { up: 'w', rect: [out - 7, AXIS - 8, out, AXIS + 8], y0: 0, y1: FLOOR, color: '#c4805e' }, 'mosque-steps');
  for (const s of [-1, 1]) kit.solid([out - 6.4, 0, s < 0 ? AXIS - 8.9 : AXIS + 8, out, FLOOR + 0.5, s < 0 ? AXIS - 8 : AXIS + 8.9], 'sandstone', STONE.red, { tag: 'mosque-steps' });
}

/** What a watcher on a far roof sees inside: paving laid up to the arches and over their sills, the tank for washing, a few trees. */
function court(kit: CityKit): void {
  floor(kit, [E + CLOISTER.deep, S + CLOISTER.deep, HALL.front, N - CLOISTER.deep], FLOOR + 0.03, 'paving', '#dba683');
  const x = -27;
  kit.skin(cs(x, FLOOR, AXIS, 9.4, 0.6, 9.4), 'marble', STONE.white);
  kit.pool([x - 4.2, AXIS - 4.2, x + 4.2, AXIS + 4.2], FLOOR + 0.62);
}
