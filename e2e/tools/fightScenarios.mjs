// Film scenes of the fights (see scenarios.mjs): how men stand, circle and wind up, each from the side and from behind.
// The bare stage of filmstrip.mjs is the open place: no stall between the camera and the men, and a ruled floor under them.

import { faceOff } from './faceOff.mjs';
import { HIT_SCENES } from './hitScenarios.mjs';

export { faceOff };

/**
 * A long lens, so that the men fill the picture. `view` is what the whole canvas (720 high) spans at them, m: a picture
 * 480 high shows two thirds of it, their feet included.
 */
const shot = { distance: 6.5, ahead: 0.9, view: 3.9, lookUp: 0.8, width: 600, height: 480, step: 0.1, fight: true };
/** A little to one side of straight behind, so that he does not hide the man in front of him. */
const BEHIND = Math.PI * 0.84;

/** Keys held one after another: `[picture, key]` lets go of the one before and holds this one (null: none). */
const holding = (...changes) => async (g, i) => {
  const at = changes.findIndex(([picture]) => picture === i);
  if (at < 0) return;
  if (at > 0 && changes[at - 1][1]) await g.page.keyboard.up(changes[at - 1][1]);
  if (changes[at][1]) await g.page.keyboard.down(changes[at][1]);
};

const winding = () => window.__khanjar.mission.guards.some((guard) => guard.fighter.state === 'windup');
/** The whole of guard `index`'s wind-up and blow, the player standing. */
const blow = (index, gap = 2.2) => ({ ...shot, setup: (g) => faceOff(g, index, { gap }), from: winding, step: 0.067, frames: 27 });

const SCENES = {
  'stand-wait': { ...shot, setup: (g) => faceOff(g, 0, { passive: true }), lead: 2, frames: 30 },
  'stand-khanjar': {
    ...shot,
    setup: async (g) => {
      await faceOff(g, 0, { passive: true });
      await g.waitGame(0.3);
      await g.page.keyboard.press('KeyQ'); // the fight drew the talwar; back to the khanjar
    },
    lead: 1.7, frames: 30,
  },
  'stand-blow': blow(0),
  'stand-blow-brute': blow(1, 2.6),
  'stand-blow-agile': blow(3),
  // Round him to the left, away from him, back in, and round the other way.
  'stand-circle': {
    ...shot, view: 4.5, setup: (g) => faceOff(g, 0, { passive: true }), lead: 1.5, frames: 44,
    during: holding([0, 'KeyA'], [14, 'KeyS'], [22, 'KeyW'], [28, 'KeyD'], [40, null]),
  },
  // Away from him until something stands behind, the key still held: his feet must stop with him.
  'stand-wall': {
    ...shot, keys: ['KeyS'], lead: 0.2, frames: 26,
    setup: async (g) => {
      await faceOff(g, 0, { passive: true });
      await g.run(() => window.__film.crate({ ahead: -1.3, height: 0.8, deep: 0.4, width: 5 }));
    },
  },
  'stand-three': {
    ...shot, distance: 8, ahead: 0.6, view: 5, width: 760, frames: 34, lead: 1,
    setup: async (g) => {
      await faceOff(g, 0, { passive: true, gap: 2.4 });
      await faceOff(g, 1, { passive: true, x: -2.4, gap: 0.6 });
      await faceOff(g, 2, { passive: true, x: 2.4, gap: 0.6 });
    },
  },
};

export const FIGHT_SCENARIOS = Object.fromEntries(Object.entries({ ...SCENES, ...HIT_SCENES }).flatMap(([name, scene]) => [
  [name, scene], [`${name}-behind`, { ...scene, side: BEHIND }],
]));
