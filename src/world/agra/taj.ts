// The tomb of Mumtaz Mahal as it stood finished by 1656, seen across the bend: white tomb and four minarets on their
// marble platform, between a red mosque and its twin, on a long red terrace over the water. In metres of the real
// monument (Koch); the caller scales it. Seen from afar only: no way in, nothing to collide with.
import { Color, type Matrix4 } from 'three';
import { place, type Batcher } from '../batch';
import { chhatri } from '../roofs';
import { UNIT_BOX, UNIT_CYLINDER, archPanel, domeGeometry, pishtaq } from '../shapes';
import { OCTAGON, TAPER, chamferedBlock, onionDome } from './forms';

const WHITE = new Color('#fffaf0');
const SHADE = new Color('#b8a998');
const RED = new Color('#a9523a');
const DEEP = new Color('#6d3425');
const BUFF = new Color('#dcb890');
const GOLD = new Color('#ffffff');
const DOME = onionDome(36);
const SMALL_DOME = domeGeometry(18);
const BLOCK = chamferedBlock(0.12);

type Put = (key: Parameters<Batcher['add']>[0], geometry: Parameters<Batcher['add']>[1], at: Matrix4, color: Color) => void;

export function addTaj(batch: Batcher, base: Matrix4): void {
  const put: Put = (key, geometry, at, color) => batch.add(key, geometry, base.clone().multiply(at), { color });
  terrace(put, batch, base);
  put('marble', UNIT_BOX, place(0, 8.7, 0, 0, 95, 5.8, 95), WHITE);
  put('marble', UNIT_BOX, place(0, 14.5, 0, 0, 96, 0.5, 96), SHADE);
  tomb(put);
  for (const x of [-44, 44]) for (const z of [-44, 44]) minaret(put, batch, base, x, z);
  for (const side of [-1, 1]) sideBuilding(put, batch, base, side);
}

function terrace(put: Put, batch: Batcher, base: Matrix4): void {
  put('sandstone', UNIT_BOX, place(0, -2, 0, 0, 300, 10.7, 112), RED);
  put('sandstone', UNIT_BOX, place(0, 8.2, 0, 0, 301, 0.7, 113), BUFF);
  for (let x = -141; x <= 141; x += 9.4) {
    put('dark', archPanel(4.2, 3), place(x, 1.2, 56.1), SHADE);
    put('sandstone', pishtaq(4.2, 3, 0.8, 0.3), place(x, 1.2, 56), BUFF);
  }
  for (const x of [-150, 150]) {
    for (const z of [-54, 54]) {
      put('sandstone', OCTAGON, place(x, -2, z, 0, 15, 24, 15), RED);
      for (const y of [8.5, 15.5, 21.6]) put('sandstone', OCTAGON, place(x, y, z, 0, 17, 0.8, 17), BUFF);
      chhatri(batch, base.clone().multiply(place(x, 22, z, Math.PI / 8, 5, 4.6, 5)), true);
    }
  }
}

function tomb(put: Put): void {
  const y = 15;
  put('marble', BLOCK, place(0, y, 0, 0, 57, 25, 57), WHITE);
  put('marble', BLOCK, place(0, y + 25, 0, 0, 57.6, 1.6, 57.6), WHITE);
  for (let q = 0; q < 4; q++) {
    const face = place(0, y, 0, (q * Math.PI) / 2);
    const on = (x: number, h: number, z: number, sx = 1, sy = 1, sz = 1): Matrix4 => face.clone().multiply(place(x, h, z, 0, sx, sy, sz));
    // The great arch of each side stands proud of the block and above its parapet.
    put('marble', UNIT_BOX, on(0, 0, 28.2, 21, 31, 2.4), WHITE);
    put('marble', pishtaq(12.6, 16, 3.6, 0.7), on(0, 0, 29.4), WHITE);
    put('interior', archPanel(12.6, 16), on(0, 0, 29.45), new Color('#c9b8a4').multiplyScalar(3.2));
    put('marble', UNIT_BOX, on(0, 0, 29.6, 5, 7, 0.2), SHADE);
    for (const x of [-10.2, 10.2]) {
      put('marble', UNIT_CYLINDER, on(x, 0, 29.4, 1.1, 34.5, 1.1), WHITE);
      put('brass', UNIT_CYLINDER, on(x, 34.5, 29.4, 0.5, 2, 0.5), GOLD);
    }
    for (const x of [-16.6, 16.6]) for (const h of [1.2, 13]) niche(put, on(x, h, 28.5));
    const corner = place(0, y, 0, ((q + 0.5) * Math.PI) / 2);
    for (const h of [1.2, 13]) niche(put, corner.clone().multiply(place(0, h, 35.5)));
  }
  put('marble', UNIT_CYLINDER, place(0, y + 25, 0, 0, 34, 12, 34), WHITE);
  put('marble', UNIT_CYLINDER, place(0, y + 36.4, 0, 0, 35.2, 1, 35.2), SHADE);
  put('marble', DOME, place(0, y + 37.2, 0, 0, 16.4, 15.4, 16.4), WHITE);
  put('brass', UNIT_CYLINDER, place(0, y + 68, 0, 0, 0.8, 9, 0.8), GOLD);
  put('brass', SMALL_DOME, place(0, y + 69.5, 0, 0, 1.1, 1.2, 1.1), GOLD);
  for (const x of [-18, 18]) for (const z of [-18, 18]) {
    put('marble', OCTAGON, place(x, y + 26, z, 0, 9, 1, 9), WHITE);
    for (let i = 0; i < 8; i++) put('marble', UNIT_BOX, place(x + Math.sin(i * 0.785) * 3.6, y + 27, z + Math.cos(i * 0.785) * 3.6, 0, 0.7, 5.2, 0.7), WHITE);
    put('interior', OCTAGON, place(x, y + 27, z, 0, 5.4, 5, 5.4), SHADE);
    put('marble', OCTAGON, place(x, y + 32, z, 0, 10, 0.7, 10), WHITE);
    put('marble', DOME, place(x, y + 32.6, z, 0, 4.1, 4.1, 4.1), WHITE);
    put('brass', UNIT_CYLINDER, place(x, y + 40.6, z, 0, 0.35, 3, 0.35), GOLD);
  }
}

function niche(put: Put, at: Matrix4): void {
  put('interior', archPanel(5, 5.4), at.clone().multiply(place(0, 0, 0.3)), new Color('#bda995').multiplyScalar(3));
  put('marble', pishtaq(5, 5.4, 1.2, 0.5), at, WHITE);
}

/** The minarets lean out a hair; from here they only need their taper, three balconies and a kiosk. */
function minaret(put: Put, batch: Batcher, base: Matrix4, x: number, z: number): void {
  put('marble', TAPER, place(x, 14.5, z, 0, 6.2, 36, 6.2), WHITE);
  for (const [h, r] of [[11.5, 7.6], [23, 7], [34.6, 6.8]] as const) put('marble', UNIT_CYLINDER, place(x, 14.5 + h, z, 0, r, 0.9, r), SHADE);
  chhatri(batch, base.clone().multiply(place(x, 50.4, z, 0, 2.6, 2.2, 2.6)), true);
}

/** Mosque to the west, guest house to the east: alike, so that the tomb stands in the middle. */
function sideBuilding(put: Put, batch: Batcher, base: Matrix4, side: number): void {
  const at = place(side * 118, 8.7, 0, (-side * Math.PI) / 2);
  const on = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): Matrix4 => at.clone().multiply(place(x, y, z, 0, sx, sy, sz));
  put('sandstone', UNIT_BOX, on(0, 0, 0, 56, 14, 22), RED);
  put('sandstone', UNIT_BOX, on(0, 14, 0, 57, 0.8, 23), BUFF);
  put('sandstone', UNIT_BOX, on(0, 0, 11, 15, 19, 1.4), RED);
  for (const [x, w, spring] of [[0, 9, 9], [-18, 7, 6], [18, 7, 6]] as const) {
    put('dark', archPanel(w, spring), on(x, 0, x === 0 ? 11.8 : 11.1), DEEP);
    put('marble', pishtaq(w, spring, 0.9, 0.4), on(x, 0, x === 0 ? 11.7 : 11), WHITE);
  }
  for (const [x, r] of [[0, 6.6], [-18, 5.4], [18, 5.4]] as const) {
    put('sandstone', UNIT_CYLINDER, on(x, 14.5, -1, r * 2, 4, r * 2), RED);
    put('marble', DOME, on(x, 18.4, -1, r, r * 0.92, r), WHITE);
  }
  for (const x of [-28, 28]) for (const z of [-11, 11]) {
    put('sandstone', OCTAGON, on(x, 0, z, 3.4, 17, 3.4), RED);
    chhatri(batch, base.clone().multiply(on(x, 17, z, 1.7, 1.7, 1.7)), true);
  }
}
