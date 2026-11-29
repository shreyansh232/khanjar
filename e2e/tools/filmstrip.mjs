// Animation review: films a scenario from the side in slow motion and saves a contact sheet.
// Usage: node e2e/tools/filmstrip.mjs <scenario> [frames] [stepSeconds] [--world] [--out=<dir>]   → film-<scenario>.png
// `--world` keeps the city visible (the default hides it so nothing blocks the body); climbing scenarios
// set `world: true` because hiding the city hid facade clipping before.
// Scenarios live in ./scenarios.mjs; each sets up the player and returns the keys to hold. A scenario may
// set `distance` (camera, m), `ahead` (look this far in front of the player, m), `lookUp` (aim this far above the feet, m) and `width` (crop, px) to
// frame two fighters, and `fight: true` to keep the guards fighting (otherwise they ignore the player).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bootGame, SHOTS } from '../harness.mjs';
import { SCENARIOS } from './scenarios.mjs';

const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
const [name = 'run', frameArg = '12', stepArg = '0.08'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const outDir = flags.find((f) => f.startsWith('--out='))?.slice(6) ?? SHOTS;
const scenario = SCENARIOS[name];
if (!scenario) throw new Error(`Unknown scenario "${name}". Try: ${Object.keys(SCENARIOS).join(', ')}`);

const game = await bootGame();
await game.begin();
await game.setInvulnerable(true, { blind: !scenario.fight });
await scenario.setup(game);
// Side camera: 4.5 m to the player's left, chest height, looking at the chest. Unless the city is kept
// (--world / scenario.world) it is hidden (collision still applies) so nothing blocks the view of the body.
await game.run(({ side, distance, ahead, hide, lookUp }) => {
  const k = window.__khanjar;
  const scene = k.player.character.root.parent;
  const world = scene.getObjectByName('world');
  if (world && hide) world.visible = false;
  k.cameraOverride = (cam) => {
    const f = k.player.yaw;
    const p = { x: k.player.position.x + Math.sin(f) * ahead, y: k.player.position.y, z: k.player.position.z + Math.cos(f) * ahead };
    const yaw = f + (side ?? Math.PI / 2);
    cam.position.set(p.x + Math.sin(yaw) * distance, p.y + lookUp + 0.3, p.z + Math.cos(yaw) * distance);
    cam.lookAt(p.x, p.y + lookUp, p.z);
  };
}, { side: scenario.side, distance: scenario.distance ?? 4.5, ahead: scenario.ahead ?? 0, lookUp: scenario.lookUp ?? 1.0, hide: !(scenario.world || flags.includes('--world')) });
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
mkdirSync(outDir, { recursive: true });
const sheet = join(outDir, `film-${name}.png`);
writeFileSync(join(dir, 'list.txt'), frames.join('\n'));
execFileSync('python3', ['-c', `
import sys
from PIL import Image
files = open(sys.argv[1]).read().split()
first = Image.open(files[0])
H = 480
w = first.width * H // first.height
ims = [Image.open(f).resize((w, H)) for f in files]
cols = int(sys.argv[3]) or (5 if w <= 200 else 4)
rows = (len(ims) + cols - 1) // cols
out = Image.new('RGB', (cols * w, rows * H))
for i, im in enumerate(ims): out.paste(im, ((i % cols) * w, (i // cols) * H))
out.save(sys.argv[2])`, join(dir, 'list.txt'), sheet, String(scenario.cols ?? 0)]);
console.log(sheet);
await game.finish();
