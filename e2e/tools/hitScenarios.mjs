// Film scenes of blows that land (see scenarios.mjs): every cut of both blades, a guard's blows on him, and the blows
// that are turned aside. Each is filmed from the side and from behind, as fightScenarios.mjs adds the second view.
import { faceOff } from './faceOff.mjs';

/** As the other fight scenes, with pictures close enough together for a reaction of half a second. */
const shot = { distance: 6.5, ahead: 0.7, view: 3.9, lookUp: 0.8, width: 600, height: 480, step: 0.05, fight: true };

/** Presses `key` on the listed pictures. */
const press = (key, ...frames) => async (g, i) => { if (frames.includes(i)) await g.page.keyboard.press(key); };
/** A guard's blow is this close (s): the film starts before the blade moves. */
const due = () => window.__khanjar.mission.guards.some((g) => g.fighter.state === 'windup' && g.fighter.windupLeft < 0.3);
const standing = (index, defend = 0.999, gap = 2.2) => (g) => faceOff(g, index, { passive: true, defend, gap });
/** E once, as soon as the guard's blow has met the raised blade. */
const counter = async (g) => {
  if (g.countered || await g.run(() => window.__khanjar.mission.guards[0].fighter.state === 'windup')) return;
  g.countered = true;
  await g.page.keyboard.press('KeyE');
};
const khanjar = async (g) => {
  await standing(0)(g);
  await g.waitGame(0.2);
  await g.page.keyboard.press('KeyQ'); // the fight drew the talwar; back to the khanjar
  await g.waitGame(1.2);
};

export const HIT_SCENES = {
  'hit-combo': { ...shot, setup: standing(0), frames: 36, during: press('KeyE', 0, 8, 18) },
  'hit-khanjar': { ...shot, setup: khanjar, frames: 30, during: press('KeyE', 0, 6, 14) },
  'hit-shove': { ...shot, setup: standing(0, 0), frames: 20, during: press('KeyG', 0) },
  'hit-block': { ...shot, setup: standing(0, 0), frames: 28, during: press('KeyE', 0) },
  'hit-taken': { ...shot, setup: (g) => faceOff(g, 0, {}), from: due, frames: 26 },
  'hit-brute': { ...shot, setup: (g) => faceOff(g, 1, { gap: 2.6 }), from: due, frames: 30 },
  'hit-held': { ...shot, setup: (g) => faceOff(g, 0, { gap: 2.5 }), from: due, keys: ['KeyF'], frames: 24 },
  'hit-counter': { ...shot, setup: (g) => faceOff(g, 0, { gap: 2.5 }), from: due, keys: ['KeyF'], frames: 40, during: counter },
};
