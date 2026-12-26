// Measures where the blades are on the frame a blow lands, in the hit scenes of the films (hitScenarios.mjs):
// node e2e/tools/fightHits.mjs [scene...]
import { bootGame } from '../harness.mjs';
import { judgeHits } from './hitMeasures.mjs';
import { HIT_SCENES } from './hitScenarios.mjs';

/** Pictures between two looks at the scene's `during`, as filmstrip.mjs gives them. */
const CHUNK = 3;

const wanted = process.argv.slice(2);
const game = await bootGame();
const wait = game.waitGame;

/** A fresh page each scene, the game's clock held by filmStage.js. */
async function open() {
  await game.page.reload();
  await game.page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 120_000 });
  await game.begin();
  await game.setInvulnerable(false, { blind: false });
  await game.run(async () => {
    window.__film = await import('/e2e/tools/filmStage.js');
    window.__sample = (await import('/e2e/tools/hitSample.js')).hitSample;
    await window.__film.holdClock();
  });
  game.waitGame = (seconds) => game.run((seconds) => window.__film.advance(seconds), seconds);
}

for (const name of wanted.length ? wanted : Object.keys(HIT_SCENES)) {
  const scene = HIT_SCENES[name];
  game.waitGame = wait;
  await open();
  await scene.setup(game);
  await game.run((n) => window.__sample(n), 1);
  for (const code of scene.keys ?? []) await game.page.keyboard.down(code);
  if (scene.from) await game.run((from) => window.__film.advanceUntil(from), String(scene.from));
  else await game.waitGame(scene.lead ?? 0.6);
  const pictures = [];
  for (let i = 0; i < scene.frames; i++) {
    await scene.during?.(game, i);
    pictures.push(...await game.run((n) => window.__sample(n), CHUNK));
  }
  for (const code of scene.keys ?? []) await game.page.keyboard.up(code);
  console.log(`\n${name}`);
  for (const line of judgeHits(pictures)) console.log(`  ${line}`);
}
if (game.errors.length) console.log(`errors in the page:\n${game.errors.join('\n')}`);
await game.finish();
