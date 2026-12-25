// Scenarios for the ground moves (see filmstrip.mjs): setting off, pulling up and turning, each from his side and, with
// `-3q`, from three quarters in front.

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

export const GROUND_SCENARIOS = Object.fromEntries(Object.entries(MOVES).flatMap(([name, scenario]) => [
  [name, scenario], [`${name}-3q`, { ...scenario, side: Math.PI * 0.25 }],
]));
