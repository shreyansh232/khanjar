// Animation review: films a scenario from the side and saves a contact sheet and two videos.
// Usage: node e2e/tools/filmstrip.mjs <scenario> [frames] [stepSeconds] [--world] [--out=<dir>]
//   → film-<scenario>.png (a picture every `stepSeconds`), film-<scenario>.mp4 (real speed), film-<scenario>-slow.mp4
//     (quarter speed) and the folder film-<scenario>/ with every picture (for compare.mjs).
// The film tool holds the game's clock (filmStage.js), so every picture is 1/60 s of game time whatever the machine does,
// and the same scenario films the same instants before and after a change. Only the canvas is filmed: no HUD.
// Scenarios live in ./scenarios.mjs; each sets up the player and returns the keys to hold. A scenario may set `distance`
// (camera, m), `side` (round from his facing, rad), `ahead` (look this far in front of him, m), `lookUp` (aim this far
// above the feet, m), `view` (m of height the picture spans; a longer lens), `still` (the camera does not turn with
// him), `width`/`height` (picture, px), `frames`,
// `step`, `cols`, `from` (start filming when this holds, else after `lead` s), `release` (let the keys go when this
// holds), and `fight: true` to keep the guards fighting (otherwise they ignore the player). Without `world: true` the
// town and passers-by are taken away and he moves on a ruled floor.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { bootGame, SHOTS } from '../harness.mjs';
import { pictures, videos } from './encode.mjs';
import { SCENARIOS } from './scenarios.mjs';

const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
const [name = 'run', frameArg, stepArg] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const outDir = resolve(flags.find((f) => f.startsWith('--out='))?.slice(6) ?? SHOTS);
const scenario = SCENARIOS[name];
if (!scenario) throw new Error(`Unknown scenario "${name}". Try: ${Object.keys(SCENARIOS).join(', ')}`);

const size = { width: scenario.width ?? 400, height: scenario.height ?? 520 };
const step = Number(stepArg ?? scenario.step ?? 0.08);
const count = Number(frameArg ?? scenario.frames ?? 12);

const game = await bootGame();
await game.begin();
await game.setInvulnerable(true, { blind: !scenario.fight });
await game.page.setViewportSize({ width: 1280, height: Math.max(720, size.height) });
const perSecond = await game.run(async () => {
  window.__film = await import('/e2e/tools/filmStage.js');
  await window.__film.holdClock();
  return window.__film.PICTURES_PER_SECOND;
});
// Game time now passes only when asked for, also for the scenarios' own waits.
game.waitGame = (seconds) => game.run((seconds) => window.__film.advance(seconds), seconds);

await scenario.setup(game);
await game.run((shot) => window.__film.dress(shot), {
  fight: Boolean(scenario.fight),
  bare: !(scenario.world || flags.includes('--world')),
  camera: {
    side: scenario.side ?? Math.PI / 2, distance: scenario.distance ?? 4.5, ahead: scenario.ahead ?? 0,
    lookUp: scenario.lookUp ?? 1.0, view: scenario.view ?? 0, still: Boolean(scenario.still),
  },
});
for (const key of scenario.keys ?? []) await game.page.keyboard.down(key);
if (scenario.from) await game.run((from) => window.__film.advanceUntil(from), String(scenario.from));
else await game.waitGame(scenario.lead ?? 0.6);

const folder = join(outDir, `film-${name}`);
rmSync(folder, { recursive: true, force: true });
mkdirSync(folder, { recursive: true });
const every = Math.round(step * perSecond);
const shot = { ...size, release: scenario.release && String(scenario.release), keys: scenario.keys ?? [] };
for (let i = 0; i < count * every; i++) {
  if (i % every === 0) await scenario.during?.(game, i / every);
  const url = await game.run((shot) => window.__film.shoot(shot), shot);
  writeFileSync(join(folder, `${String(i).padStart(4, '0')}.jpg`), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
}

const sheet = join(outDir, `film-${name}.png`);
pictures('sheet', sheet, scenario.cols || (size.width <= 220 ? 5 : 4), every, folder);
console.log([sheet, ...videos(folder, join(outDir, `film-${name}`))].join('\n'));
if (game.errors.length) console.log(`errors in the page:\n${game.errors.join('\n')}`);
await game.finish();
