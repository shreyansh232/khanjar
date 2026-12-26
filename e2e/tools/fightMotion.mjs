// Measures how men move in the fight scenes (fightScenarios.mjs), 60 samples a second of game time:
// node e2e/tools/fightMotion.mjs [scene...]
//   held    the longest a man stays in one pose (no joint of him moves 1 cm against his own feet's middle), s
//   slide   how far a foot on the ground drifts over it: the worst and the 95th of a hundred, cm
//   knee    how bent his knees are: the mean, and the 5th to the 95th of a hundred, degrees
//   blade   pictures in which his blade is in a body, and the deepest it is in, cm
//   hands   pictures in which one of his hands is in a body
import { bootGame } from '../harness.mjs';
import { judge } from './fightMeasures.mjs';
import { SCENARIOS } from './scenarios.mjs';

const SCENES = [
  'stand-wait', 'stand-khanjar', 'stand-circle', 'stand-wall', 'stand-three', 'stand-blow', 'stand-blow-brute', 'stand-blow-agile',
  'fight-combo', 'fight-block', 'fight-khanjar',
];
/** Pictures between two looks at the scene's `during`, as filmstrip.mjs gives them with a step of 0.1 s. */
const CHUNK = 6;

const wanted = process.argv.slice(2);
const game = await bootGame();
const wait = game.waitGame;

/** A fresh page each scene, the game's clock held by filmStage.js. */
async function open() {
  await game.page.reload();
  await game.page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 120_000 });
  await game.begin();
  await game.setInvulnerable(true, { blind: false });
  await game.run(async () => {
    window.__film = await import('/e2e/tools/filmStage.js');
    window.__sample = (await import('/e2e/tools/fightSample.js')).sample;
    await window.__film.holdClock();
  });
  game.waitGame = (seconds) => game.run((seconds) => window.__film.advance(seconds), seconds);
}

for (const name of wanted.length ? wanted : SCENES) {
  const scene = SCENARIOS[name];
  game.waitGame = wait;
  await open();
  await scene.setup(game);
  for (const code of scene.keys ?? []) await game.page.keyboard.down(code);
  if (scene.from) await game.run((from) => window.__film.advanceUntil(from), String(scene.from));
  else await game.waitGame(scene.lead ?? 0.6);
  const pictures = [];
  const chunks = Math.ceil(((scene.frames ?? 30) * (scene.step ?? 0.1) * 60) / CHUNK);
  for (let i = 0; i < chunks; i++) {
    await scene.during?.(game, i);
    pictures.push(...await game.run((n) => window.__sample(n), CHUNK));
  }
  for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) await game.page.keyboard.up(code);
  console.log(`\n${name}`);
  for (const line of judge(pictures)) console.log(`  ${line}`);
}
if (game.errors.length) console.log(`errors in the page:\n${game.errors.join('\n')}`);
await game.finish();
