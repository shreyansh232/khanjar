// Rai Mukund's marble yard at the stone landing: Makrana blocks come off the lighters up a timber slip, are stacked,
// sawn under wet sand, carved and polished here for the tomb down river. White on brown: nothing else in the city looks
// like it. Stacks step up into sheds and sheds into the counting house, so it is a playground of blocks.
import { CylinderGeometry, Matrix4, TorusGeometry } from 'three';
import { place } from '../batch';
import { colour, cs } from '../fortKit';
import type { Vec2 } from '../layout';
import { createRng, range, type Rng } from '../rand';
import { UNIT_BOX, UNIT_CYLINDER, archPanel, domeGeometry, pishtaq } from '../shapes';
import { addBoat } from './boats';
import { STONE, type CityKit } from './cityKit';
import { archRow } from './parts';
import type { TreeSpec } from './trees';
import { bullockCart, fence } from './yard';

const ROPE = new TorusGeometry(0.4, 0.09, 6, 16).rotateX(Math.PI / 2);
const DRUM = new CylinderGeometry(0.5, 0.5, 1, 18).rotateZ(Math.PI / 2);
const DOME = domeGeometry(20);
const LEAF = pishtaq(1.1, 1.3, 0.25, 0.14);
const LATTICE = archPanel(1.1, 1.3);

/** Stacks of blocks: [x, z, courses, long side along x?]. Heights rise in steps a man can climb. */
const STACKS: readonly (readonly [number, number, number, boolean])[] = [
  [-171, -52, 2, true], [-167.6, -54.5, 3, false], [-172, -58.5, 1, true], [-160, -51.5, 2, false], [-156.5, -53.5, 1, true],
  [-176, -71, 2, false], [-172.5, -74, 1, true], [-144, -51, 1, true], [-140.5, -54, 2, false], [-178.5, -86, 1, false],
  [-168, -99, 2, true], [-164, -103, 3, true], [-159.5, -100, 1, false], [-143, -101, 1, true],
];

export const MARBLE_TREES: readonly TreeSpec[] = [
  { species: 'neem', x: -150, z: -58, h: 10 }, { species: 'palm', x: -181, z: -62, h: 11 }, { species: 'palm', x: -183, z: -64.5, h: 9 }, { species: 'neem', x: -137, z: -107, h: 9 },
];
export const MARBLE_PATHS: readonly (readonly Vec2[])[] = [
  [[-130, -46.5], [-153, -47], [-153.5, -63.5], [-164.5, -65], [-181, -66.5]],
  [[-153.5, -63.5], [-151, -93], [-170, -93.5], [-179, -79]],
];

export function addMarbleYard(kit: CityKit): void {
  const rng = createRng(1632);
  for (const [x, z, n, alongX] of STACKS) stack(kit, x, z, n, alongX, rng);
  countingHouse(kit);
  sawShed(kit, -147, -73.5);
  carversShed(kit, -166, -83);
  landing(kit);
  crane(kit, -183.6, -76.5);
  finishedWork(kit);
  bullockCart(kit, -157.5, -68.5, 'x', 1, 'stone', true);
  bullockCart(kit, -147, -48.5, 'x', 1, 'stone', true);
  bullockCart(kit, -139, -92.5, 'z', -1, 'empty');
  chips(kit, rng);
  fence(kit, [[-133.5, -50], [-134.5, -66], [-132, -79], [-135, -92], [-133.5, -110], [-146, -112.5]], 1.25);
}

/** Rough blocks on timber bearers, never quite square to one another. */
function stack(kit: CityKit, x: number, z: number, courses: number, alongX: boolean, rng: Rng): void {
  const [w, d] = alongX ? [2.6, 1.5] : [1.5, 2.6];
  for (let c = 0; c < courses; c++) {
    const [ox, oz] = [range(rng, -0.12, 0.12), range(rng, -0.12, 0.12)];
    const tone = ['#fbf6ea', '#f3ecdd', '#efe6d6'][c % 3];
    kit.solid(cs(x + ox, 0.12 + c * 0.98, z + oz, w, 0.92, d), 'marble', tone, { tag: 'block', grime: 0.4 });
    for (const s of [-1, 1]) kit.skin(alongX ? cs(x + s * 0.9, c * 0.98 - (c ? 0.02 : 0), z, 0.16, 0.14, d + 0.2) : cs(x, c * 0.98 - (c ? 0.02 : 0), z + s * 0.9, w + 0.2, 0.14, 0.16), 'wood', '#8d7253');
  }
  if (courses === 1) kit.solid(cs(x + (alongX ? 2.1 : 0.2), 0, z + (alongX ? 0.2 : 2.1), 1.2, 0.62, 1.1), 'marble', '#f3ecdd', { tag: 'block' });
}

/** Two storeys of brick and lime where the contractor keeps his ledgers and his eye on the yard. */
function countingHouse(kit: CityKit): void {
  kit.climbable('my-house', [-146.5, 0, -90, -136.5, 7.2, -80], 'plaster', '#ead9b6', 'nesw');
  kit.skin([-146.7, 7.2, -90.2, -136.3, 7.36, -79.8], 'sandstone', STONE.buff);
  archRow(kit, { side: 'e', line: -146.5, from: -89.5, to: -80.5, y: 0, bay: 2.8, open: 2, spring: 1.7, color: '#ead9b6', trim: STONE.red });
  archRow(kit, { side: 'n', line: -80, from: -146, to: -137, y: 0, bay: 2.8, open: 1.5, spring: 1.5, color: '#ead9b6', trim: STONE.red, shade: 'dark' });
  // A lower wing on the yard side: the step up from blocks to roof.
  kit.solid([-150.5, 0, -88, -146.5, 2.5, -82.5], 'brick', '#ecd4c2', { tag: 'lean-to' });
  kit.skin([-150.8, 2.5, -88.3, -146.5, 2.62, -82.2], 'plaster', '#d8bb90');
  kit.skin([-150.52, 0, -86.4, -150.48, 1.9, -85.2], 'dark', '#ffffff');
}

/** Open shed of round posts; two frames where a toothless blade is drawn to and fro over wet sand. */
function sawShed(kit: CityKit, x: number, z: number): void {
  canopy(kit, x, z, 9, 7, 2.6);
  for (const s of [-1, 1]) {
    const bx = x + s * 2.2;
    kit.solid(cs(bx, 0, z, 1.3, 1, 2.6), 'marble', '#fbf6ea', { tag: 'block' });
    for (const t of [-1, 1]) kit.skin(cs(bx, 0, z + t * 1.7, 0.12, 2.1, 0.12), 'timber', '#8f7052');
    kit.skin(cs(bx, 1.95, z, 0.1, 0.1, 3.5), 'timber', '#8f7052');
    kit.skin(cs(bx, 0.7, z, 0.012, 0.36, 3.3), 'iron', '#9a9a98');
    kit.skin(cs(bx + 0.9, 0, z, 0.5, 0.42, 0.5), 'plain', '#9c4f30', { round: true });
  }
}

function canopy(kit: CityKit, x: number, z: number, w: number, d: number, h: number): void {
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) kit.solid(cs(x + (sx * w) / 2, 0, z + (sz * d) / 2, 0.22, h, 0.22), 'timber', '#8f7052', { tag: 'post' });
  kit.collide(cs(x, h, z, w + 0.8, 0.2, d + 0.8), 'shed-roof', 'roof');
  kit.deco((batch) => {
    for (const s of [-1, 1]) {
      const slope = place(x, h + 0.12, z + (s * d) / 4).multiply(new Matrix4().makeRotationX(s * 0.07));
      batch.add('thatch', UNIT_BOX, slope.multiply(place(0, -0.12, 0, 0, w + 1, 0.24, d / 2 + 0.55)), { color: colour('#b9a26c') });
    }
  });
}

/** Where panels are cut and stones let into them: low benches, half-made work leaning on every post. */
function carversShed(kit: CityKit, x: number, z: number): void {
  canopy(kit, x, z, 10.5, 7.5, 2.6);
  for (const [dx, dz] of [[-3.2, -1.6], [0.3, 1.4], [3.4, -1.2]] as const) {
    kit.solid(cs(x + dx, 0, z + dz, 1.9, 0.42, 1.1), 'marble', '#fbf6ea', { tag: 'block' });
    kit.skin(cs(x + dx, 0.42, z + dz, 1.5, 0.012, 0.8), 'plain', '#e9e2d4');
    for (let i = 0; i < 5; i++) kit.skin(cs(x + dx - 0.55 + i * 0.27, 0.43, z + dz + ((i % 2) - 0.5) * 0.3, 0.12, 0.012, 0.12), 'plain', ['#2f6b5a', '#8c2f2a', '#c08a2c', '#28456f'][i % 4]);
  }
  leaningPanels(kit, x - 5.25, z - 2, 4);
}

function leaningPanels(kit: CityKit, x: number, z: number, count: number): void {
  kit.deco((batch) => {
    for (let i = 0; i < count; i++) {
      const at = place(x - 0.3, 0.02, z + i * 1.35, -Math.PI / 2).multiply(new Matrix4().makeRotationX(-0.2));
      batch.add('marble', LEAF, at, { color: colour('#fbf6ea') });
      batch.add('jali', LATTICE, at.clone().multiply(place(0, 0, 0.07)), { color: colour('#f6f0e4') });
    }
  });
  kit.collide([x - 0.9, 0, z - 0.9, x, 1.6, z + (count - 1) * 1.35 + 0.9], 'panels');
}

/** Timber slip from the bank into the river, and the lighter it is unloading. */
function landing(kit: CityKit): void {
  const [x0, x1, z0, z1] = [-194.5, -181, -83.5, -78.5];
  kit.solid([x0, 0, z0, x1, 0.86, z1], 'wood', '#a08362', { tag: 'landing' });
  kit.solid([x1, 0, z0, x1 + 1.2, 0.43, z1], 'wood', '#a08362', { tag: 'landing' });
  for (let x = x0 + 0.6; x < x1; x += 2.6) for (const z of [z0 - 0.12, z1 + 0.12]) kit.solid(cs(x, 0, z, 0.3, 1.5, 0.3), 'timber', '#7d6146', { tag: 'landing', round: true });
  kit.solid(cs(-187, 0.86, -81.6, 2.4, 0.9, 1.3), 'marble', '#fbf6ea', { tag: 'block' });
  for (let i = 0; i < 5; i++) kit.skin(cs(-190.5 + i * 1.9, 0.86, -80.2, 0.16, 0.12, 1.5), 'timber', '#8f7052');
  kit.deco((batch) => batch.add('sacking', ROPE, place(-184, 0.95, -79.3, 0, 1, 1, 1), { color: colour('#b39a6a') }));
  addBoat(kit, { kind: 'lighter', x: -198.6, z: -80, turned: true });
  addBoat(kit, { kind: 'lighter', x: -205, z: -98 });
}

/** Sheer-legs and a drum turned by men: how a two-ton block leaves a boat. */
function crane(kit: CityKit, x: number, z: number): void {
  kit.deco((batch) => {
    const leg = (dx: number, dz: number, rx: number, rz: number, h: number): void => {
      const at = place(x + dx, 0.4, z + dz).multiply(new Matrix4().makeRotationX(rx)).multiply(new Matrix4().makeRotationZ(rz));
      batch.add('timber', UNIT_CYLINDER, at.multiply(place(0, 0, 0, 0, 0.26, h, 0.26)), { color: colour('#8f7052') });
    };
    leg(1.4, 1.6, -0.2, 0.32, 8.2);
    leg(1.4, -1.6, 0.2, 0.32, 8.2);
    leg(5.4, 0, 0, 0.78, 10.6);
    batch.add('timber', DRUM, place(x + 3.2, 1.1, z, Math.PI / 2, 2.6, 0.7, 0.7), { color: colour('#7d6146') });
    batch.add('sacking', UNIT_CYLINDER, place(x - 1.2, 2.6, z, 0, 0.06, 5.6, 0.06), { color: colour('#b39a6a') });
    batch.add('marble', UNIT_BOX, place(x - 1.2, 1.75, z, 0.3, 1.5, 0.8, 0.9), { color: colour('#fbf6ea') });
  });
  for (const dz of [-1.6, 1.6]) kit.collide(cs(x + 1.3, 0, z + dz, 0.5, 3, 0.5), 'crane');
  kit.collide(cs(x + 3.2, 0, z, 0.9, 1.5, 2.8), 'crane');
}

/** Pieces waiting for a boat to the tomb: column shafts, a dome's cap, a cusped arch laid out in two halves. */
function finishedWork(kit: CityKit): void {
  for (let i = 0; i < 4; i++) {
    const z = -97 - (i % 2) * 0.75;
    kit.solid([-157.4, i > 1 ? 0.66 : 0, z - 0.33, -153.4, (i > 1 ? 0.66 : 0) + 0.66, z + 0.33], 'marble', '#fbf6ea', { tag: 'column' });
  }
  kit.deco((batch) => batch.add('marble', DOME, place(-174.5, 0.02, -66, 0, 1.3, 1.1, 1.3), { color: colour('#fbf6ea') }));
  kit.collide(cs(-174.5, 0, -66, 2.2, 1.1, 2.2), 'block');
  leaningPanels(kit, -150.6, -89.5, 1);
}

/** White dust and spoil wherever stone is worked. */
function chips(kit: CityKit, rng: Rng): void {
  kit.deco((batch) => {
    for (let i = 0; i < 150; i++) {
      const s = range(rng, 0.06, 0.24);
      batch.add('marble', UNIT_BOX, place(range(rng, -178, -138), 0, range(rng, -106, -50), rng() * 3, s * 1.5, s * 0.7, s), { color: colour('#efe6d6') });
    }
  });
  for (const [x, z, w, d] of [[-147, -73.5, 11, 9], [-166, -83, 12.5, 9.5], [-168, -55, 9, 7]] as const) {
    kit.deco((batch) => batch.add('dirt', UNIT_BOX, place(x, -0.02, z, 0, w, 0.045, d), { color: colour('#e9dfcc') }));
  }
}
