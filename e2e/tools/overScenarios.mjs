// Scenarios for going over things, rolling and creeping (see filmstrip.mjs): a crate is put in the way of a runner, low, waist
// high, high and deep; each from his side and, with `-behind`, as the player sees him.

const RUN = ['ShiftLeft', 'KeyW'];

const over = (height, deep) => ({
  setup: async (g) => {
    await g.teleport(0, 0, -36);
    await g.run((crate) => window.__film.crate(crate), { ahead: 6, height, deep });
  },
  keys: RUN, from: (player) => player.position.z > -31.8, step: 0.07, frames: 18, cols: 6, distance: 6, view: 2.8,
});

/** A fall he rolls out of on the run, and a dodge as a fight throws him into one. */
const ROLLS = {
  'roll-land': {
    setup: (g) => g.teleport(0, 5, -36), keys: RUN, from: (player) => player.position.y < 1.6, step: 0.07, frames: 18, cols: 6,
    // A wider picture, aimed low: the camera is still coming down after him when he lands.
    distance: 6, view: 4.2, lookUp: 0.4,
  },
  'roll-dodge': {
    setup: (g) => g.teleport(0, 0, -36), lead: 0.4, step: 0.06, frames: 14, cols: 7, distance: 6, view: 2.8,
    during: async (g, i) => {
      if (i !== 1) return;
      await g.run(async () => {
        const { dodge } = await import('/src/player/combatMoves.ts');
        window.__khanjar.player.perform(dodge(window.__khanjar.player.yaw, 5.5, 0.55), true);
      });
    },
  },
};

/** Down on C, a few creeping steps, and up again. */
const CREEPS = {
  creep: {
    setup: (g) => g.teleport(0, 0, -36), lead: 0.3, step: 0.12, frames: 24, cols: 8, distance: 6, view: 2.8,
    during: async (g, i) => {
      if (i === 1 || i === 20) await g.page.keyboard.press('KeyC');
      if (i === 5) await g.page.keyboard.down('KeyW');
      if (i === 17) await g.page.keyboard.up('KeyW');
    },
  },
};

const HEIGHTS = { 'over-low': over(0.55, 0.6), 'over-waist': over(1, 0.6), 'over-high': over(1.3, 0.7), 'over-deep': over(1.1, 1.6) };

export const OVER_SCENARIOS = Object.fromEntries(Object.entries({ ...HEIGHTS, ...ROLLS, ...CREEPS }).flatMap(([name, scenario]) => [
  [name, scenario], [`${name}-behind`, { ...scenario, side: Math.PI }],
]));
