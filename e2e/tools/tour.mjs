// Fixed-camera screenshots of the world for visual review: `node e2e/tools/tour.mjs [outDir]`.
// Each view is [name, camera position, look-at point]; the player is parked out of sight.
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { bootGame } from '../harness.mjs';

const VIEWS = [
  ['fort-from-bazaar-street', [-1, 1.7, 2], [-60, 6, 0]],
  ['fort-from-bazaar-roof', [-12, 8.7, -20], [-90, 10, 0]],
  ['road-from-bazaar', [-24, 3, 0], [-70, 6, 0]],
  ['fort-from-maidan', [-60, 4, 24], [-80, 6, -4]],
  ['gate-close', [-64, 2, 6], [-76, 5, 0]],
  ['fort-aerial', [-40, 60, 70], [-120, 0, 0]],
  ['fort-aerial-west', [-110, 55, -62], [-125, 0, 5]],
  ['ward-from-gate', [-79, 2, 0], [-110, 3, 0]],
  ['ward-north', [-100, 4, -4], [-95, 3, 18]],
  ['ward-south', [-100, 4, 4], [-96, 2, -20]],
  ['guardroom', [-85.5, 2.2, 12.2], [-80, 1.4, 17]],
  ['cells', [-85, 2.2, -12], [-81, 1.2, -18]],
  ['magazine', [-116, 2.2, 14], [-116, 1.5, 24]],
  ['barracks-ground', [-109, 2.2, -16], [-112, 1.2, -24]],
  ['barracks-upper', [-109, 6, -16], [-113, 4.8, -24]],
  ['stable', [-92, 2.4, -16.5], [-92, 1.3, -24]],
  ['stable-yard', [-106, 3, -14], [-96, 1, -20]],
  ['hall', [-96, 2.5, -9], [-112, 3, 0]],
  ['hall-inside', [-105.5, 2.4, 3], [-116, 2.6, -1]],
  ['tents', [-105, 3, 11], [-94, 1.5, 18]],
  ['inner-gate', [-120, 2.2, 7], [-128, 4, 0]],
  ['palace-court', [-129, 2.2, 0], [-148, 2.4, 0]],
  ['palace-north-arcade', [-146, 2, 4], [-148, 3, 14]],
  ['palace-aerial', [-125, 40, -30], [-148, 0, 0]],
  ['daftar', [-150, 2, 15.8], [-158, 2, 22]],
  ['daftar-high', [-149, 5.5, 16], [-158, 3, 22]],
  ['daftar-skylight', [-150, 12, 12], [-156, 7.7, 20]],
  ['stair-hall', [-133.5, 2.2, 15.5], [-139, 2, 22]],
  ['audience-hall', [-134, 2.2, -15.2], [-143, 1.6, -22]],
  ['west-apartments', [-156.5, 1.9, 0.5], [-163, 1.5, 3]],
  ['rampart-walk', [-76, 15.8, -18], [-76, 14, 20]],
  ['rampart-north', [-100, 15.8, 28], [-140, 14, 28]],
  ['stairs', [-86, 3, 14], [-96, 5, 25]],
  ['bazaar-from-rampart', [-76, 16, 0], [0, 4, 0]],
  ['postern-outside', [-135, 2.6, 40], [-135, 2, 30]],
  ['culvert-outside', [-103.5, 2.2, -38], [-103.5, 1, -30]],
  ['road-houses', [-46, 2, -4], [-38, 5, 8]],
  ['mohalla-lane', [-10, 1.7, -64], [-10, 3, -88]],
  ['mohalla-roofs', [6, 9, -46], [-20, 4, -90]],
  ['mosque-street', [-6, 1.7, 45], [-20, 8, 62]],
  ['mosque-air', [-75, 50, 40], [-20, 5, 92]],
  ['square', [-92, 1.8, 60], [-70, 4, 100]],
  ['square-roofs', [-100, 9, 45], [-74, 3, 96]],
  ['mansion-garden', [-127, 2, 75], [-160, 4, 75]],
  ['mansion-river', [-200, 6, 60], [-172, 5, 82]],
  ['mansion-air', [-112, 40, 40], [-152, 0, 78]],
  ['ghat', [-160, 5, 108], [-182, 1, 128]],
  ['nakhas', [-107, 1.8, -94], [-118, 1.5, -80]],
  ['nakhas-air', [-70, 34, -44], [-104, 0, -82]],
  ['marble-yard', [-136, 2, -52], [-165, 1, -80]],
  ['sarai-court', [54, 1.8, -2], [86, 4, -10]],
  ['sarai-air', [28, 34, -44], [66, 0, 4]],
  ['katra-lane', [38, 1.7, 63], [60, 3, 62]],
  ['garden', [48, 1.8, 112], [70, 4, 113]],
  ['garden-air', [25, 30, 95], [70, 0, 115]],
  ['village', [66, 1.8, -58], [56, 2, -70]],
  ['toll', [86, 1.9, -38], [101, 1.5, -42]],
  ['country-west', [28, 9, -20], [120, 0, -10]],
  ['country-south', [-100, 15, -42], [-60, 0, -200]],
];

const out = process.argv[2] ?? join(import.meta.dirname, '..', 'shots');
mkdirSync(out, { recursive: true });
const game = await bootGame();
await game.begin();
await game.teleport(-120, 0, 38); // outside the fort's north wall, out of nearly every view
for (const [name, eye, at] of VIEWS) {
  await game.run(([eye, at]) => {
    window.__khanjar.cameraOverride = (cam) => { cam.position.set(...eye); cam.lookAt(...at); };
  }, [eye, at]);
  await game.page.waitForTimeout(400);
  await game.page.screenshot({ path: join(out, `tour-${name}.png`) });
}
console.log(`errors: ${game.errors.length ? game.errors.join('\n') : 'none'}`);
await game.finish();
process.exit(0);
