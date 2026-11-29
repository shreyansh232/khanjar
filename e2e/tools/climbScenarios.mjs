// Climbing scenarios for the filmstrip tool. All keep the city visible so clipping shows.
// A "street face" is looked at from the street: the player stands 1.5 m off the wall facing it.

/** Teleports to `dist` m off the street face of the first building face matching `pick`, facing it. */
async function facing(g, { pick = () => true, u = 0, dist = 1.5, y = 0, dx = 0 } = {}) {
  return g.run(async ({ u, dist, y, dx, pick }) => {
    const { LEDGE_FACES } = await import('/src/world/ledges.ts');
    const face = LEDGE_FACES.find(new Function('f', `return (${pick})(f)`));
    const half = face.width / 2 - 1.5;
    // 'clear': the end of the wall furthest from the balcony, so nothing blocks the camera.
    const uu = u === 'balcony' ? face.balconyU : u === 'clear' ? (face.balconyU > 0 ? -half : half) : u;
    const x = face.origin.x + face.along.x * uu + face.normal.x * dist;
    const z = face.origin.z + face.along.z * uu + face.normal.z * dist;
    const yaw = Math.atan2(-face.normal.x, -face.normal.z);
    window.__khanjar.player.teleport(x + dx, y, z, yaw);
    return { id: face.buildingId, u: uu };
  }, { u, dist, y, dx, pick: String(pick) });
}

const base = { world: true, side: -Math.PI * 0.5, distance: 3.4, width: 340, lookUp: 1.7 };
const streetFace = (f) => f.buildingId === 'b11' && f.normal.x === 1;
const balconyFace = (f) => f.balconyU !== null && f.kind === 'street' && f.rows.length > 3;

export const CLIMB_SCENARIOS = {
  catch: { ...base, setup: (g) => facing(g, { pick: streetFace, dist: 1.3 }), keys: ['KeyW'], lead: 0.02,
    during: async (g, i) => { if (i === 0) await g.page.keyboard.press('Space'); } },
  /** Catches the chhajja, then lets the keys go: the pose held while hanging. */
  hang: { ...base, setup: (g) => facing(g, { pick: streetFace, dist: 1.2, u: 'clear' }), keys: ['KeyW', 'Space'], lead: 0.9,
    during: async (g, i) => { if (i === 0) for (const k of ['KeyW', 'Space']) await g.page.keyboard.up(k); } },
  chain: { ...base, setup: (g) => facing(g, { pick: streetFace, dist: 1.2, u: 'clear' }), keys: ['KeyW', 'Space'], lead: 0.2, distance: 5, lookUp: 1.2, cols: 6, width: 300 },
  sunshade: { ...base, setup: (g) => facing(g, { pick: streetFace, dist: 1.2, u: 'clear' }), keys: ['KeyW', 'Space'], lead: 0.8, cols: 6, width: 280 },
  balcony: { ...base, distance: 6, cols: 6, width: 300, lookUp: 1.5, setup: (g) => facing(g, { pick: balconyFace, u: 'balcony', dist: 1.2 }), keys: ['KeyW', 'Space'], lead: 0.4 },
  mantle: { ...base, cols: 6, width: 300, setup: (g) => facing(g, { pick: streetFace, dist: 1.2 }), keys: ['KeyW', 'Space'], lead: 2.3 },
  stall: { ...base, distance: 6, setup: (g) => g.run(() => window.__khanjar.player.teleport(-2.3, 0, -24, -Math.PI / 2)),
    keys: ['KeyW', 'Space'], lead: 0.2, cols: 6, width: 300,
    // The first jump press scrambles up onto the stall; a second one leaps for the chhajja.
    during: async (g, i) => {
      if (i === 5) await g.page.keyboard.up('Space');
      if (i === 6) await g.page.keyboard.down('Space');
    } },
};
