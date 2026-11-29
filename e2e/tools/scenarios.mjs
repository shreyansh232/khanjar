// Scenarios for the filmstrip tool. Teleports face north (W = +Z, D = -X).
export const SCENARIOS = {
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
