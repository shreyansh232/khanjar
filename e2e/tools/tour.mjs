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
  ['fort-aerial', [-40, 45, 50], [-100, 0, 0]],
  ['courtyard', [-84, 3, -12], [-106, 3, 4]],
  ['hall-close', [-92, 2, -9], [-106, 3, 0]],
  ['rampart-walk', [-76, 15.8, -18], [-76, 14, 20]],
  ['stairs', [-86, 3, 14], [-96, 5, 25]],
  ['bazaar-from-rampart', [-76, 16, 0], [0, 4, 0]],
  ['road-houses', [-46, 2, -4], [-38, 5, 8]],
];

const out = process.argv[2] ?? join(import.meta.dirname, '..', 'shots');
mkdirSync(out, { recursive: true });
const game = await bootGame();
await game.begin();
await game.teleport(-100, 0, 30.5); // behind the fort's north wall, out of every view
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
