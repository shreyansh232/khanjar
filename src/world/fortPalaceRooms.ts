// Furnishing of the qiladar's palace: the daftar (record room) with its desk, shelves and ledger chest,
// the munshi's chamber, the stair hall and upper rooms, the west apartments and the audience hall.
import { cs, type Kit } from './fortKit';
import { arcade } from './fortArcade';
import {
  bench, bolster, brazier, charpai, chest, dais, desk, jar, rug, scrollShelf, table,
} from './fortFurnish';
import { HALL_FRONT, hallScreens, hallStores } from './fortDarkHall';
import { hangingLamp, lampStand } from './fortLamps';

/** The daftar's key spots, as the plan exports them. */
export const DAFTAR = {
  room: [-164, 0, 14.7, -148.2, 7.4, 26] as const,
  /** Where the munshi stands to work: in front of the desk (which is at z = 23.5). */
  desk: [-156, 21] as const,
  chest: [-161.5, 0, 25.2] as const,
  backDoor: [-148, 18] as const,
  skylight: [-156, 7.7, 20] as const,
  /** Behind the desk, where a frightened man gets down, and where the munshi does. */
  hides: [-156.4, 24.3] as const,
  munshiHides: [-154.8, 24.3] as const,
};

/** The audience hall, kept without a lamp for the one who sits in it among what is stacked there. */
export const HALL = {
  room: [-150, 0, -26, -132, 6, -14] as const,
  /** Where Mukund sits with his book, facing the one window. */
  seat: [-136.6, -16] as const,
  /** The bay of its front, of six from the west, that has a lattice and not a curtain: his window. */
  window: 4,
  /** The broken lattice in its roof, over the highest heap. */
  lattice: { x0: -140.4, z0: -22.4, x1: -138.8, z1: -20.8 },
};
const PIERS_N = { from: -153.5, to: -132.3, bays: 7 };

export function furnishPalace(kit: Kit): void {
  daftar(kit);
  munshi(kit);
  stairHall(kit);
  gallery(kit);
  westApartments(kit);
  southWest(kit);
  audienceHall(kit);
}

function daftar(kit: Kit): void {
  rug(kit, -156, 19.9, 5.4, 4.4, '#7a2f2a');
  rug(kit, -156, 16.4, 2.2, 3.2, '#2c4a7a', 0.025);
  dais(kit, -156, 23.2, 6.4, 3.0, 0.3, 'plaster', '#f2ead8');
  desk(kit, -156, 0.3, 23.5, 0);
  [-158.6, -153.4].forEach((x, i) => bolster(kit, x, 22.2, 1, ['#a3302a', '#2c4a7a'][i], 0.32));
  bolster(kit, -156, 22.0, 0, '#d08a2a', 0.32);
  const [cx, , cz] = DAFTAR.chest;
  chest(kit, cx, cz, 0, 'fort-ledger-chest');
  scrollShelf(kit, -163.775, 18, 'e', 4.2, 0);
  scrollShelf(kit, -163.775, 23, 'e', 4.2, 2);
  scrollShelf(kit, -151.5, 25.775, 's', 4.2, 1);
  lampStand(kit, -161.3, 15.6);
  lampStand(kit, -150.6, 15.6);
  lampStand(kit, -153.4, 25.3);
  jar(kit, -149.2, 24.9);
  hangingLamp(kit, -160, 19.5, 7.4, 2.2);
  hangingLamp(kit, -152, 19.5, 7.4, 2.2);
  // The back door the munshi bars from inside: a beam across it, held in brackets.
  const [bx, bz] = DAFTAR.backDoor;
  kit.solid([bx - 0.2, 0, bz - 0.9, bx + 0.2, 2.8, bz + 0.9], 'wood', '#a88458', { tag: 'fort-daftar-back' });
  for (const y of [0.9, 1.8]) kit.skin(cs(bx - 0.28, y, bz, 0.1, 0.14, 2.3), 'wood', '#d4b088');
}

function munshi(kit: Kit): void {
  rug(kit, -144.5, 21.5, 3.2, 3.4, '#a3302a');
  charpai(kit, -146.6, 24.6, 1, 2);
  desk(kit, -144.3, 0, 25.2, 0);
  bolster(kit, -144.3, 24.2, 0, '#d08a2a');
  chest(kit, -142.4, 16.4, 0);
  scrollShelf(kit, -141.425, 23.8, 'w', 2, 3);
  lampStand(kit, -147.2, 15.6);
  hangingLamp(kit, -144.5, 21.5, 3.6, 0.7);
}

function stairHall(kit: Kit): void {
  rug(kit, -135.6, 19.4, 3.4, 4.6, '#2f7048');
  bench(kit, -132.9, 25.1, 1);
  lampStand(kit, -133.4, 15.4);
  jar(kit, -133.3, 23.6);
  jar(kit, -141.7, 15.5, 0.45, 0.8);
  hangingLamp(kit, -135.6, 19.4, 3.6, 0.7);
  kit.lift(3.9, () => {
    rug(kit, -136, 20, 4.4, 5, '#7a2f5c');
    bolster(kit, -133.6, 23, 1, '#2c4a7a');
    bolster(kit, -133.6, 21, 1, '#d08a2a');
    table(kit, -136, 17.5, 1.4, 0.8, 0.45);
    lampStand(kit, -133.4, 15.4);
    jar(kit, -133.4, 24.9);
    hangingLamp(kit, -136, 20, 7.4, 1.4, '#b8d4ff');
  });
}

/** The upper rooms (munshi's lodging and library) and the gallery deck over the front arcade. */
function gallery(kit: Kit): void {
  kit.lift(3.9, () => {
    rug(kit, -144.5, 21, 3.4, 4.4, '#2c4a7a');
    charpai(kit, -146.5, 24.6, 1, 4);
    chest(kit, -142.4, 16.6, 0);
    scrollShelf(kit, -141.425, 23.6, 'w', 2, 1);
    desk(kit, -145, 0, 16.4, 0);
    lampStand(kit, -147.1, 22);
    hangingLamp(kit, -144.5, 20, 7.4, 1.4);
  });
  // The beam is wholly inside the deck's slab, so only the slab's faces are drawn there.
  arcade(kit, { axis: 'x', line: 11.4, from: PIERS_N.from, to: PIERS_N.to - 0.005, bays: PIERS_N.bays, top: 3.355, beam: 3.895, tag: 'fp-daftar.arcade', mat: 'sandstone', color: '#e8c89a', depth: 0.6, inlay: '#a9553a' });
  // From the west wing's wall to the east: a gap at the wall let a climber hang behind the floor, where nobody could see him.
  kit.solid([-155, 3.35, 11.0, -132, 3.9, 14.0], 'sandstone', '#d9b48a', { tag: 'fp-daftar.deck' });
  kit.solid([-155, 3.9, 11.0, -132, 4.9, 11.15], 'jali', '#d9b48a', { tag: 'fp-daftar.rail' });
  kit.solid([-132.15, 3.9, 11.0, -132, 4.9, 14.0], 'jali', '#d9b48a', { tag: 'fp-daftar.rail' });
  bolster(kit, -150, 12.6, 0, '#a3302a', 3.92);
  bolster(kit, -146, 12.6, 0, '#2c4a7a', 3.92);
}

function westApartments(kit: Kit): void {
  // North room: the qiladar's bedchamber.
  dais(kit, -161.4, 10.2, 3.4, 2.4, 0.5, 'wood', '#b98f66');
  kit.skin(cs(-161.4, 0.5, 10.2, 3.1, 0.12, 2.1), 'cloth', '#a3302a');
  bolster(kit, -162.8, 10.2, 1, '#efe4cc', 0.62);
  rug(kit, -158.5, 9.4, 3.6, 3.6, '#2c4a7a');
  chest(kit, -163.4, 6.2, 1);
  chest(kit, -156.7, 13, 0);
  lampStand(kit, -156.4, 6);
  jar(kit, -163.4, 13.2);
  // Middle room: the diwan with bolsters round a carpet.
  rug(kit, -159.6, 0, 6.2, 6.4, '#7a2f2a');
  [-2.6, 0, 2.6].forEach((z, i) => bolster(kit, -163.3, z, 1, ['#d08a2a', '#2c4a7a', '#a3302a'][i], 0.03));
  table(kit, -159.8, 0, 1.2, 1.2, 0.4, 'marble');
  brazier(kit, -156.6, -3);
  lampStand(kit, -156.4, 3.4);
  hangingLamp(kit, -159.6, 0, 6 - 0.3, 2.4);
  // South room: a library with writing desk and shelves.
  scrollShelf(kit, -163.775, -9, 'e', 4.4, 2);
  desk(kit, -159.4, 0, -9, 1);
  bolster(kit, -158.4, -9, 1, '#2f7048');
  rug(kit, -159.2, -9.2, 3.4, 4.4, '#d8c9b0');
  lampStand(kit, -156.4, -12.8, 0, '#a8c8ff');
  hangingLamp(kit, -159.4, -9, 5.7, 1.6, '#a8c8ff');
  jar(kit, -156.5, -5.6, 0.45, 0.8);
}

function southWest(kit: Kit): void {
  dais(kit, -161.5, -22.5, 3.6, 2.6, 0.5, 'wood', '#b98f66');
  kit.skin(cs(-161.5, 0.5, -22.5, 3.3, 0.12, 2.3), 'cloth', '#2f7048');
  rug(kit, -156.5, -19.5, 4, 3.4, '#a3302a');
  chest(kit, -163.4, -16.8, 1);
  chest(kit, -151.8, -24.8, 0);
  scrollShelf(kit, -157, -25.775, 'n', 3, 3);
  lampStand(kit, -151.4, -15.6);
  jar(kit, -163.4, -25.2);
}

function audienceHall(kit: Kit): void {
  dais(kit, -141, -24.2, 6.4, 3.2, 0.45, 'marble', '#efe6d4');
  dais(kit, -141, -24.4, 3.0, 1.4, 0.7, 'marble', '#f4ece0');
  rug(kit, -141, -19.5, 3, 9, '#7a2f2a');
  [-145.5, -136.5].forEach((x, i) => rug(kit, x, -19.8, 4.2, 6, ['#2c4a7a', '#2f7048'][i]));
  for (const x of [-146.4, -135.6]) bolster(kit, x, -22.4, 1, '#d08a2a', 0.47);
  hallStores(kit);
  // Its back and east end stand 5 mm inside the walls, which are then all that is drawn there.
  arcade(kit, { axis: 'x', ...HALL_FRONT, top: 3.6, beam: 5.7, tag: 'fp-hall.n', mat: 'marble', color: '#f1eadc', depth: 0.7 });
  hallScreens(kit);
}
