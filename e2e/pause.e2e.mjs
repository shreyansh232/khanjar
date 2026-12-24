// The pause menu and hold-to-restart, end to end. Run: node e2e/pause.e2e.mjs
import { bootGame } from './harness.mjs';

const game = await bootGame({ limit: 90 });
const { check, page, run } = game;
page.setDefaultTimeout(10_000);
let failed = 1;

const paused = () => page.locator('.kh-pause').isVisible();
/** Where everyone is, to tell a frozen world from a running one. */
const world = () => run(() => {
  const { mission, player } = window.__khanjar;
  return JSON.stringify([window.__gameTime, player.position.toArray(), mission.guards.map((g) => g.position.toArray()), mission.porters.map((p) => p.toArray())]);
});
/** True when nothing moves over `ms` of wall time. */
const frozen = async (ms = 1200) => {
  const before = await world();
  await page.waitForTimeout(ms);
  return before === (await world());
};
/**
 * Tells the game it holds the pointer lock, then that it lost it; `key` is pressed in the same instant, as the
 * Esc that lost it would be.
 */
const loseLock = (key) => run((key) => {
  const set = (element) => Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => element });
  set(document.querySelector('#game'));
  document.dispatchEvent(new Event('pointerlockchange'));
  delete document.pointerLockElement;
  document.dispatchEvent(new Event('pointerlockchange'));
  if (key) window.dispatchEvent(new KeyboardEvent('keydown', { code: key }));
}, key);

try {
  // Headless Chromium sometimes grants a real lock on a click or key press, which would swallow Esc and the
  // mouse clicks below: refuse every request, as a browser does for a second after Esc.
  await run(() => { document.querySelector('#game').requestPointerLock = () => Promise.reject(new Error('refused')); });
  await game.begin();
  await game.setInvulnerable(true);
  await game.waitGame(0.5);

  await page.keyboard.press('KeyP');
  await page.waitForTimeout(200);
  check('P opens the pause menu', await paused());
  const widths = await run(() => [...document.querySelectorAll('.kh-pause .kh-button')].map((b) => Math.round(b.getBoundingClientRect().width)));
  check('the menu buttons are one width', widths.length === 2 && widths[0] === widths[1], widths);
  check('the world stands still while paused', await frozen());
  await game.shot('p01-paused.png');
  const at = await game.player();
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyE');
  await page.keyboard.press('KeyP');
  await game.waitGame(0.4);
  const after = await game.player();
  check('P resumes, and keys typed at the menu did not reach the game', !(await paused())
    && Math.hypot(after.x - at.x, after.z - at.z) < 0.05 && after.mode === 'ground', { at, after });
  check('the world runs again', !(await frozen(600)));

  await loseLock('Escape');
  check('losing the pointer (Esc) pauses, and that same Esc does not close the menu', await paused());
  check('the world stands still after a lost pointer', await frozen(700));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  check('a later Esc resumes', !(await paused()));
  check('with no pointer held after a pause, a click is asked for', await page.locator('.kh-relock').isVisible());
  // Chrome can report a free pointer twice; the second report once reopened the menu after a restart.
  await run(() => document.dispatchEvent(new Event('pointerlockchange')));
  await page.waitForTimeout(150);
  check('being told again that the pointer is free does not pause', !(await paused()));

  await run(() => window.dispatchEvent(new Event('blur')));
  check('losing the window pauses', await paused());

  const focus = () => run(() => document.activeElement?.dataset.act ?? document.activeElement?.dataset.set);
  const stored = () => run(() => JSON.parse(localStorage.getItem('khanjar.settings') ?? '{}'));
  const first = await focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const second = await focus();
  await page.keyboard.press('ArrowLeft');
  const volume = (await stored()).volume;
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  const sensitivity = (await stored()).sensitivity;
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  const { quality } = await stored();
  check('the menu works from the keyboard: volume, look speed and picture are kept',
    first === 'resume' && second === 'volume' && Math.abs(volume - 0.75) < 1e-6 && Math.abs(sensitivity - 1.1) < 1e-6 && quality === 'medium',
    { first, second, volume, sensitivity, quality });

  // A controller: Menu opens and closes it, the D-pad chooses, A presses.
  const resume = page.locator('.kh-pause [data-act="resume"]');
  await resume.click();
  await page.waitForTimeout(100);
  const told = await resume.textContent();
  await game.shot('p03-picture.png');
  const waits = await paused() && await frozen(200);
  await page.waitForFunction(() => document.querySelector('.kh-pause').classList.contains('kh-hidden'), null, { timeout: 60_000 }).catch(() => undefined);
  check('another picture is made ready before play goes on', /Preparing/.test(told) && waits && !(await paused()), { told, waits });
  await run(() => {
    const button = () => ({ pressed: false, value: 0 });
    window.__pad = { mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, button) };
    navigator.getGamepads = () => [window.__pad];
  });
  const tapPad = async (index) => {
    await run((i) => { window.__pad.buttons[i] = { pressed: true, value: 1 }; }, index);
    await page.waitForTimeout(250);
    await run((i) => { window.__pad.buttons[i] = { pressed: false, value: 0 }; }, index);
    await page.waitForTimeout(250);
  };
  await tapPad(9);
  const opened = await paused();
  await tapPad(13);
  const down = await focus();
  await tapPad(12);
  await tapPad(0);
  const jumped = await game.player();
  check('a controller opens, steps through and resumes without jumping', opened && down === 'restart' && !(await paused()) && jumped.mode === 'ground',
    { opened, down, mode: jumped.mode });
  await run(() => { navigator.getGamepads = () => []; });

  // With a scene on screen the menu still pauses, but offers no restart from under it.
  await run(() => {
    const { story } = window.__khanjar;
    window.__playing = Object.getOwnPropertyDescriptor(story, 'playing');
    Object.defineProperty(story, 'playing', { configurable: true, get: () => 'target' });
  });
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(200);
  const underScene = { open: await paused(), offered: await page.locator('.kh-pause [data-act="restart"]').isVisible() };
  check('no restart is offered from under a cutscene', underScene.open && !underScene.offered, underScene);
  await page.keyboard.press('KeyP');
  await run(() => Object.defineProperty(window.__khanjar.story, 'playing', window.__playing));

  // Restart: from the menu, and by holding R. A tap does nothing.
  await game.teleport(0, 0, -20);
  await page.keyboard.press('KeyP');
  await page.locator('.kh-pause [data-act="restart"]').click();
  await game.waitGame(0.3);
  check('Restart in the menu starts the contract over', (await game.player()).z < -36 && !(await paused()), await game.player());

  await game.teleport(0, 0, -20);
  await page.keyboard.press('KeyR');
  await game.waitGame(1);
  check('a tap of R does not restart', Math.abs((await game.player()).z + 20) < 0.5, await game.player());
  await page.keyboard.down('KeyR');
  await game.waitGame(0.4);
  await game.shot('p02-hold.png');
  await game.waitGame(0.8);
  await page.keyboard.up('KeyR');
  check('holding R restarts', (await game.player()).z < -36, await game.player());

  await page.setViewportSize({ width: 700, height: 1000 });
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(400);
  await game.shot('p03-paused-narrow.png');
  check('no page errors', game.errors.length === 0, game.errors.slice(0, 3));
  failed = 0;
} catch (err) {
  check('suite ran to the end', false, String(err));
} finally {
  failed = (await game.finish()) || failed;
  process.exit(failed ? 1 : 0);
}
