// Scenarios for going over things (see filmstrip.mjs): a crate is put in the way of a runner, low, waist high, high and
// deep; each from his side and, with `-behind`, as the player sees him.

const RUN = ['ShiftLeft', 'KeyW'];

const over = (height, deep) => ({
  setup: async (g) => {
    await g.teleport(0, 0, -36);
    await g.run((crate) => window.__film.crate(crate), { ahead: 6, height, deep });
  },
  keys: RUN, from: (player) => player.position.z > -31.8, step: 0.07, frames: 18, cols: 6, distance: 6, view: 2.8,
});

const HEIGHTS = { 'over-low': over(0.55, 0.6), 'over-waist': over(1, 0.6), 'over-high': over(1.3, 0.7), 'over-deep': over(1.1, 1.6) };

export const OVER_SCENARIOS = Object.fromEntries(Object.entries(HEIGHTS).flatMap(([name, scenario]) => [
  [name, scenario], [`${name}-behind`, { ...scenario, side: Math.PI }],
]));
