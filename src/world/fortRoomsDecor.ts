// The finishing layer of every room: ledgers, food, maps, dice, cannonballs, bedding, hookahs, wall hangings,
// sword pegs and lamp niches, placed on the tables, beds and walls that fortWardRooms.ts and fortPalaceRooms.ts set up.
import { bolster, table } from './fortFurnish';
import {
  bedRoll, cannonballs, diceGame, hookah, lampNiche, ledger, mapSheet, plate, ropeCoil, swordPegs, wallHanging,
} from './fortDecor';
import { CylinderGeometry } from 'three';
import { place } from './batch';
import { colour, cs, type Kit } from './fortKit';

const TUBE = new CylinderGeometry(0.5, 0.5, 1, 14).rotateX(Math.PI / 2);

export function decorateRooms(kit: Kit): void {
  guardroom(kit);
  cells(kit);
  magazine(kit);
  barracks(kit);
  palace(kit);
}

function guardroom(kit: Kit): void {
  ledger(kit, -81.6, 0.8, 15.2);
  mapSheet(kit, -80.5, 0.8, 15.6, 0.7, 0.5);
  plate(kit, -79.9, 0.8, 14.8);
  diceGame(kit, -84.2, 0.03, 15.3);
  bolster(kit, -84.2, 14.2, 0, '#2c4a7a', 0.02);
  bolster(kit, -84.2, 16.4, 0, '#d08a2a', 0.02);
  swordPegs(kit, -79.6, 11.25, 'n', 1.5);
  lampNiche(kit, -86.3, 17.2, 'e', 1.7);
  lampNiche(kit, -86.3, 12.4, 'e', 1.7);
  wallHanging(kit, -82.1, 19.3, 's', 1.2, 1.0, 0.8, '#d8c9a8', 'cloth');
  bedRoll(kit, -85.6, 0.42, 13.4, 0, '#7a2f5c');
  bedRoll(kit, -85.6, 0.42, 18.7, 0, '#2f7048');
}

function cells(kit: Kit): void {
  ledger(kit, -81.3, 0.8, -12.4);
  plate(kit, -80.2, 0.8, -12.3);
  lampNiche(kit, -86.3, -12.6, 'e', 1.7);
  bedRoll(kit, -80.8, 0.0, -17.6, 0, '#9a8a6a');
  bedRoll(kit, -85.4, 0.0, -16.2, 1, '#8a7a5a');
}

function magazine(kit: Kit): void {
  for (const x of [-119.6, -112.4]) {
    kit.solid(cs(x, 0, 20.6, 0.9, 0.35, 2.6), 'wood', '#c8a47c', { tag: 'fort-cradle' });
    kit.collide(cs(x, 0.35, 20.6, 0.5, 0.5, 2.4), 'fort-cradle');
    kit.deco((batch) => batch.add('brass', TUBE, place(x, 0.6, 20.6, 0, 0.5, 2.4, 0.5), { color: colour('#7a6a3e') }));
  }
  kit.skin(cs(-112.4, 0.0, 22.8, 1.4, 0.02, 1.2), 'cloth', '#7a6a4a');
  cannonballs(kit, -118.7, 16.4);
  cannonballs(kit, -113.4, 16.4);
  ropeCoil(kit, -117.2, 23.2);
  ropeCoil(kit, -114.4, 22.4);
  plate(kit, -116, 0.8, 22.2);
  ledger(kit, -116.6, 0.8, 22.5);
  lampNiche(kit, -122, 18.5, 'e', 1.9);
  lampNiche(kit, -110, 18.5, 'w', 1.9);
}

function barracks(kit: Kit): void {
  ledger(kit, -116.7, 0.8, -16.3);
  plate(kit, -115.7, 0.8, -16.3);
  swordPegs(kit, -117.5, -25.3, 'n', 1.8);
  wallHanging(kit, -107.7, -19.6, 'w', 1.2, 1.3, 1.0, '#a3302a');
  lampNiche(kit, -107.7, -17.8, 'w', 1.9);
  lampNiche(kit, -121.4, -21.2, 'e', 1.9);
  [-16.7, -18.9, -21.1, -23.3].forEach((z, i) => bedRoll(kit, -108.4, 0.42, z + 0.55, 0, ['#7a2f5c', '#2c4a7a', '#2f7048', '#d08a2a'][i]));
  kit.lift(3.9, () => {
    table(kit, -111, -20.4, 1.2, 0.7, 0.45);
    plate(kit, -111.3, 0.45, -20.4);
    plate(kit, -110.7, 0.45, -20.2);
    diceGame(kit, -111, 0.0, -22.9);
    [-17.5, -19.7, -21.9, -24.1].forEach((z, i) => bedRoll(kit, -113.6, 0.42, z + 0.55, 0, ['#a3302a', '#2c4a7a', '#d08a2a', '#2f7048'][i]));
    kit.skin(cs(-111, 2.7, -20, 6.2, 0.02, 0.02), 'plain', '#6b5a44');
    ['#e8dcc0', '#a3302a', '#2c4a7a', '#e8dcc0'].forEach((c, i) => kit.skin(cs(-113.8 + i * 1.6, 1.95, -20, 0.7, 0.75, 0.03), 'cloth', c));
    lampNiche(kit, -107.7, -17.8, 'w', 1.9);
  });
}

function palace(kit: Kit): void {
  hookah(kit, -143.0, 0.02, 22.8);
  wallHanging(kit, -147.8, 23.2, 'e', 1.2, 1.4, 1.2, '#7a2f2a');
  wallHanging(kit, -132.7, 23.9, 'w', 1.2, 1.5, 1.1, '#2c4a7a');
  lampNiche(kit, -132.7, 17.4, 'w', 1.7);
  wallHanging(kit, -163.8, 10.2, 'e', 1.0, 2.6, 1.5, '#7a2f5c');
  hookah(kit, -158.6, 0.02, 1.4);
  kit.skin(cs(-160.9, 0.03, -1.8, 1.0, 0.01, 1.0), 'cloth', '#d8c9a8');
  for (const [dx, dz] of [[0, 0.35], [0, -0.35], [0.35, 0], [-0.35, 0]]) kit.skin(cs(-160.9 + dx, 0.04, -1.8 + dz, 0.25, 0.01, 0.25), 'cloth', '#a3302a');
  ledger(kit, -159.4, 0.38, -9.2);
  wallHanging(kit, -160.2, -14.7, 's', 1.2, 1.8, 1.3, '#2f7048');
  wallHanging(kit, -146, -25.95, 'n', 1.6, 1.6, 2.6, '#a3302a', 'cloth');
  wallHanging(kit, -136, -25.95, 'n', 1.6, 1.6, 2.6, '#a3302a', 'cloth');
  hookah(kit, -139.3, 0.47, -23.9);
  plate(kit, -142.4, 0.5, -24.4);
}
