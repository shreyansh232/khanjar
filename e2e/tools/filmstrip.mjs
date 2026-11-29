// Animation review: films a scenario from the side in slow motion and saves a contact sheet.
// Usage: node e2e/tools/filmstrip.mjs <scenario> [frames] [stepSeconds]   → e2e/shots/film-<scenario>.png
// Scenarios live in ./scenarios.mjs; each sets up the player and returns the keys to hold. A scenario may
// set `distance` (camera, m), `ahead` (look this far in front of the player, m) and `width` (crop, px) to
// frame two fighters, and `fight: true` to keep the guards fighting (otherwise they ignore the player).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bootGame, SHOTS } from '../harness.mjs';
import { SCENARIOS } from './scenarios.mjs';

const [name = 'run', frameArg = '12', stepArg = '0.08'] = process.argv.slice(2);
const scenario = SCENARIOS[name];
if (!scenario) throw new Error(`Unknown scenario "${name}". Try: ${Object.keys(SCENARIOS).join(', ')}`);

const game = await bootGame();
await game.begin();
await game.setInvulnerable(true, { blind: !scenario.fight });
await scenario.setup(game);
// Side camera: 4.5 m to the player's left, chest height, looking at the chest. The city is hidden
// (collision still applies) so nothing blocks the view of the body.
await game.run(({ side, distance, ahead }) => {
  const k = window.__khanjar;
  const scene = k.player.character.root.parent;
  const world = scene.getObjectByName('world');
  if (world) world.visible = false;
  k.cameraOverride = (cam) => {
    const f = k.player.yaw;
    const p = { x: k.player.position.x + Math.sin(f) * ahead, y: k.player.position.y, z: k.player.position.z + Math.cos(f) * ahead };
    const yaw = f + (side ?? Math.PI / 2);
    cam.position.set(p.x + Math.sin(yaw) * distance, p.y + 1.3, p.z + Math.cos(yaw) * distance);
    cam.lookAt(p.x, p.y + 1.0, p.z);
  };
}, { side: scenario.side, distance: scenario.distance ?? 4.5, ahead: scenario.ahead ?? 0 });
for (const key of scenario.keys ?? []) await game.page.keyboard.down(key);
await game.waitGame(scenario.lead ?? 0.6);
await game.run(() => { window.__khanjar.timeScale = 0.2; });

const dir = mkdtempSync(join(tmpdir(), 'film-'));
const frames = [];
for (let i = 0; i < Number(frameArg); i++) {
  await scenario.during?.(game, i);
  const file = join(dir, `f${String(i).padStart(2, '0')}.png`);
  const width = scenario.width ?? 400;
  await game.page.screenshot({ path: file, clip: { x: 640 - width / 2, y: 120, width, height: 520 } });
  frames.push(file);
  await game.waitGame(Number(stepArg));
}
const sheet = join(SHOTS, `film-${name}.png`);
writeFileSync(join(dir, 'list.txt'), frames.join('\n'));
execFileSync('python3', ['-c', `
import sys
from PIL import Image
files = open(sys.argv[1]).read().split()
first = Image.open(files[0])
w = first.width * 260 // first.height
ims = [Image.open(f).resize((w, 260)) for f in files]
cols = 6 if w <= 200 else 4
rows = (len(ims) + cols - 1) // cols
out = Image.new('RGB', (cols * w, rows * 260))
for i, im in enumerate(ims): out.paste(im, ((i % cols) * w, (i // cols) * 260))
out.save(sys.argv[2])`, join(dir, 'list.txt'), sheet]);
console.log(sheet);
await game.finish();
