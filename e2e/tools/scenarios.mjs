// Scenarios for the filmstrip tool. Teleports face north (W = +Z, D = -X).
import { CLIMB_SCENARIOS } from './climbScenarios.mjs';
import { GROUND_SCENARIOS } from './groundScenarios.mjs';
import { OVER_SCENARIOS } from './overScenarios.mjs';

export const SCENARIOS = {
  ...CLIMB_SCENARIOS,
  ...GROUND_SCENARIOS,
  ...OVER_SCENARIOS,
  walk: { setup: (g) => g.teleport(0, 0, -36), keys: ['KeyW'] },
  run: { setup: (g) => g.teleport(0, 0, -36), keys: ['ShiftLeft', 'KeyW'] },
  stop: {
    setup: (g) => g.teleport(0, 0, -36),
    keys: ['ShiftLeft', 'KeyW'],
    lead: 1.2,
    during: async (g, i) => { if (i === 2) { await g.page.keyboard.up('KeyW'); await g.page.keyboard.up('ShiftLeft'); } },
  },
  climb: {
    setup: (g) => g.teleport(-3.0, 0, -15.6),
    keys: ['KeyD', 'Space'],
    side: Math.PI * 0.8,
    lead: 0.4,
  },
  jump: { setup: (g) => g.teleport(-8, 7, -20), keys: ['ShiftLeft', 'KeyD', 'Space'], lead: 0.5 },
};

/** One clip on the player with the talwar (or khanjar) in hand: `node e2e/tools/filmstrip.mjs clip-slash1 18 0.1`. */
const CLIPS = ['guard', 'block', 'slash1', 'slash2', 'slash3', 'stab', 'jab', 'cross', 'heavy', 'counter', 'finisher',
  'shove', 'hitChest', 'hitHead', 'knockback', 'stagger', 'dodge', 'die', 'hang', 'climb', 'jump', 'fall'];
for (const anim of CLIPS) {
  SCENARIOS[`clip-${anim}`] = {
    setup: async (g) => {
      await g.teleport(-8, 7, -20); // a roof: no crowd walking through the shot
      await g.run((anim) => {
        const root = window.__khanjar.player.character.root;
        const sword = !['stab', 'jab', 'cross'].includes(anim);
        root.getObjectByName('talwar_hand').visible = sword;
        root.getObjectByName('khanjar_hand').visible = !sword;
      }, anim);
    },
    during: async (g, i) => {
      if (i === 0) await g.run((anim) => window.__khanjar.player.character.play(anim, { once: true, fade: 0.05 }), anim);
    },
  };
}

/**
 * Fight scenes on the open street south of the bazaar: the player at (0, -32) facing north, guard `index`
 * `gap` m ahead facing him and provoked. `passive` stops him attacking; `defend` forces his block/dodge roll.
 */
async function faceOff(g, index, { gap = 2.2, passive = false, defend = 0.999, x = 0 } = {}) {
  await g.teleport(0, 0, -32);
  await g.run(({ index, gap, passive, defend, x }) => {
    const { mission } = window.__khanjar;
    const guard = mission.guards[index];
    guard.position.set(x, 0, -32 + gap);
    guard.faceToward({ x: 0, z: -40 }, 100);
    guard.fighter.rand = () => defend;
    if (passive) guard.fighter.beginAttack = () => false;
    else delete guard.fighter.beginAttack; // back to the class method after an earlier passive scene
    guard.provoke({ x: 0, z: -32 });
  }, { index, gap, passive, defend, x });
}

/** Presses `key` on the listed frames. */
const press = (key, ...frames) => async (g, i) => { if (frames.includes(i)) await g.page.keyboard.press(key); };
/** Presses `key` once, the first frame the guard's blow is due within `lead` seconds. */
const pressBeforeBlow = (key, index, lead) => async (g) => {
  const due = await g.run((index) => window.__khanjar.mission.guards[index].fighter.windupLeft, index);
  if (due <= lead && !g.pressedOnce) { g.pressedOnce = true; await g.page.keyboard.press(key); }
};
const fightShot = { distance: 6, ahead: 1.1, width: 760, lead: 0.15, fight: true };

Object.assign(SCENARIOS, {
  'fight-combo': { ...fightShot, setup: (g) => faceOff(g, 0, { passive: true }), during: press('KeyE', 0, 4, 9) },
  'fight-enemy': { ...fightShot, setup: (g) => faceOff(g, 0, { gap: 3 }) },
  'fight-block': { ...fightShot, setup: (g) => faceOff(g, 0, { gap: 2.5 }), keys: ['KeyF'] },
  'fight-counter': {
    ...fightShot, setup: (g) => faceOff(g, 0, { gap: 2.5 }), keys: ['KeyF'], during: pressBeforeBlow('KeyE', 0, 0.3),
  },
  'fight-dodge': { ...fightShot, setup: (g) => faceOff(g, 0, { gap: 2.5 }), during: pressBeforeBlow('Space', 0, 0.25) },
  'fight-shove': {
    ...fightShot,
    setup: (g) => faceOff(g, 0, { passive: true, defend: 0 }),
    during: async (g, i) => {
      if (i === 0 || i === 11) await g.page.keyboard.press('KeyE');
      if (i === 6) await g.page.keyboard.press('KeyG');
    },
  },
  'fight-khanjar': {
    ...fightShot,
    setup: async (g) => {
      await faceOff(g, 0, { passive: true });
      await g.waitGame(0.1);
      await g.page.keyboard.press('KeyQ'); // the fight drew the talwar; back to the khanjar
    },
    during: press('KeyE', 0, 3, 6),
  },
  'fight-agile': { ...fightShot, setup: (g) => faceOff(g, 3, { passive: true, defend: 0 }), during: press('KeyE', 0, 8) },
  'fight-brute': { ...fightShot, setup: (g) => faceOff(g, 1, { gap: 2.6 }), during: press('KeyG', 1) },
  'fight-streak': {
    ...fightShot,
    setup: async (g) => {
      await faceOff(g, 0, { passive: true });
      await faceOff(g, 2, { passive: true, x: 1.4, gap: 1.8 });
      await g.run(() => { window.__khanjar.mission.guards[0].fighter.health = 10; });
    },
    during: press('KeyE', 0, 9),
  },
  'stealth-stab': {
    ...fightShot,
    setup: async (g) => {
      await g.teleport(0, 0, -32);
      await g.run(() => {
        const guard = window.__khanjar.mission.guards[0];
        guard.position.set(0, 0, -31);
        guard.faceToward({ x: 0, z: 0 }, 100);
      });
    },
    during: press('KeyE', 0),
  },
});
