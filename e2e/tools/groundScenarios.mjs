// Scenarios for the ground moves (see filmstrip.mjs): setting off, pulling up and turning, each from his side and, with
// `-3q`, from three quarters in front; and the gaits, from his side and, with `-behind`, as the player sees him.

const street = (g) => g.teleport(0, 0, -36);
const RUN = ['ShiftLeft', 'KeyW'];

/** At picture `step`, puts the keys of `down` down and lets those of `up` go. */
const keysAt = (step, { down = [], up = [] }) => async (g, i) => {
  if (i !== step) return;
  for (const key of up) await g.page.keyboard.up(key);
  for (const key of down) await g.page.keyboard.down(key);
};

const shot = { setup: street, lead: 0.5, step: 0.1, frames: 18, cols: 6, distance: 5, still: true };

const MOVES = {
  setoff: { ...shot, during: keysAt(2, { down: RUN }) },
  'setoff-back': { ...shot, during: keysAt(2, { down: ['ShiftLeft', 'KeyS'] }) },
  // Let go half a stride apart, so that each foot takes a turn at being down.
  'halt-run': { ...shot, keys: RUN, lead: 0.7, during: keysAt(2, { up: RUN }) },
  'halt-run-other': { ...shot, keys: RUN, lead: 1.06, during: keysAt(2, { up: RUN }) },
  // A run held this long has become a sprint.
  'halt-sprint': { ...shot, keys: RUN, lead: 1.9, during: keysAt(2, { up: RUN }) },
  'halt-walk': { ...shot, keys: ['KeyW'], lead: 1.4, during: keysAt(2, { up: ['KeyW'] }) },
  'turn-90': { ...shot, during: keysAt(2, { down: ['KeyD'] }) },
  'turn-180': { ...shot, during: keysAt(2, { down: ['KeyS'] }) },
  reverse: { ...shot, keys: RUN, lead: 1.1, during: keysAt(2, { up: ['KeyW'], down: ['KeyS'] }) },
};

/** A second and a bit of each gait, once he is well into it. */
const GAITS = {
  'gait-walk': { ...shot, keys: ['KeyW'], lead: 1.4, still: false },
  'gait-run': { ...shot, keys: RUN, lead: 0.9, still: false, step: 0.07 },
  'gait-sprint': { ...shot, keys: RUN, lead: 2.5, still: false, step: 0.07 },
};

/** Every scenario of `all` as it is and, under its name with `suffix`, seen from `side`. */
const twice = (all, suffix, side) => Object.entries(all).flatMap(([name, scenario]) => [
  [name, scenario], [`${name}-${suffix}`, { ...scenario, side }],
]);

export const GROUND_SCENARIOS = Object.fromEntries([...twice(MOVES, '3q', Math.PI * 0.25), ...twice(GAITS, 'behind', Math.PI)]);
