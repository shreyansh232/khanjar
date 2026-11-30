// What makes the fort look lived in: washing on a line, grain and sacks by the magazine, saddles and
// bridles in the stable, a pot on every cook fire, carpets aired over the palace gallery rail, a scribe's
// lean-to by the gate wall and flags on the bastions.
import { CylinderGeometry } from 'three';
import { place } from './batch';
import { colour, cs, type Kit } from './fortKit';
import { TOWERS } from './fortLayout';
import { flagpole } from './fortDetail';
import { bolster, crate, desk, jar, rug, sacks } from './fortFurnish';

const POT = new CylinderGeometry(0.5, 0.38, 1, 14);
const CLOTHS = ['#a3302a', '#2c4a7a', '#e8dcc0', '#d08a2a', '#2f7048', '#7a2f5c'];

export function addLife(kit: Kit): void {
  laundry(kit, -106.4, -100.2, -11.6);
  magazineYard(kit);
  tack(kit);
  cookPots(kit);
  gallery(kit);
  scribe(kit);
  for (const t of TOWERS.filter((x) => x.pavilion)) {
    const sx = t.x > -120 ? 1 : -1;
    flagpole(kit, t.x + sx * 3.2, 14, t.z + (t.z > 0 ? 1 : -1) * 3.2, 4.5, '#c0392b');
  }
}

/** A washing line between two posts, with cloths hung along it. */
function laundry(kit: Kit, x0: number, x1: number, z: number): void {
  for (const x of [x0, x1]) kit.solid(cs(x, 0, z, 0.14, 3.2, 0.14), 'wood', '#a07c58', { tag: 'fort-pole' });
  kit.skin([x0, 3.0, z - 0.01, x1, 3.02, z + 0.01], 'plain', '#6b5a44');
  for (let i = 0; i < 6; i++) {
    const x = x0 + 0.6 + i * ((x1 - x0 - 1.2) / 5);
    kit.skin(cs(x, 2.0 + (i % 2) * 0.15, z, 0.7, 1.0 - (i % 2) * 0.15, 0.03), 'cloth', CLOTHS[i % CLOTHS.length]);
  }
}

/** Grain jars and sacks beside the magazine door, ready for the porters. */
function magazineYard(kit: Kit): void {
  jar(kit, -112.6, 11.5, 0.6, 1.0);
  jar(kit, -111.5, 11.2, 0.5, 0.8);
  jar(kit, -119.6, 11.4, 0.6, 1.0);
  sacks(kit, -121, 11.4, 1.4, 0.8);
  sacks(kit, -110.2, 11.3, 1.2, 0.8);
  crate(kit, -121.4, 0.8, 11.4, 0.7);
}

/** Saddles, blankets and bridles hung on the stable's stall dividers and back wall. */
function tack(kit: Kit): void {
  for (const x of [-97.8, -94.8, -91.8, -88.8, -85.8]) {
    kit.skin(cs(x, 1.35, -25.85, 0.7, 0.22, 0.25), 'cloth', '#7a2f2a');
    kit.skin(cs(x, 1.05, -25.9, 0.6, 0.3, 0.12), 'wood', '#b98f66');
    kit.skin(cs(x + 0.5, 1.5, -25.9, 0.04, 0.6, 0.04), 'dark', '#8a8a8a');
    kit.skin(cs(x + 0.5, 1.1, -25.9, 0.2, 0.02, 0.2), 'brass', '#ffffff');
  }
}

/** A big brass pot on a tripod over each tent's fire. */
function cookPots(kit: Kit): void {
  for (const [x, z] of [[-96.4, 17.1], [-90.5, 17.1]]) {
    kit.deco((batch) => batch.add('brass', POT, place(x, 0.38, z, 0, 0.8, 0.5, 0.8), { color: colour('#9a7a40') }));
    for (const [dx, dz] of [[-0.35, -0.35], [0.35, -0.35], [0, 0.4]]) kit.skin(cs(x + dx, 0.25, z + dz, 0.05, 0.9, 0.05), 'wood', '#6a4c34');
  }
}

/** Carpets hung over the gallery rail to air. */
function gallery(kit: Kit): void {
  [-152, -148.2, -144.4, -140.6, -136.8].forEach((x, i) => {
    kit.skin(cs(x, 3.3, 10.96, 1.7, 1.55, 0.05), 'carpet', ['#a3302a', '#2c4a7a', '#d08a2a', '#2f7048', '#7a2f5c'][i]);
    kit.skin(cs(x, 4.85, 11.0, 1.7, 0.08, 0.12), 'wood', '#a07c58');
  });
}

/** A lean-to against the gate wall where a scribe logs everyone who comes in. */
function scribe(kit: Kit): void {
  for (const z of [20.8, 23.6]) kit.solid(cs(-80.4, 0, z, 0.14, 2.6, 0.14), 'wood', '#a07c58', { tag: 'fort-pole' });
  kit.skin([-80.6, 2.6, 20.7, -78, 2.75, 23.7], 'cloth', '#d8c9a8');
  desk(kit, -79.2, 0, 22.2, 1);
  bolster(kit, -80.0, 22.2, 1, '#a3302a');
  rug(kit, -79.6, 22.2, 1.8, 2.4, '#2c4a7a');
}
