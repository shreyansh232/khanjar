// Climbing scenarios for the filmstrip tool. All keep the city visible so clipping shows.
// A "street face" is looked at from the street: the player stands 1.5 m off the wall facing it.

/** Teleports to `dist` m off the street face of the first building face matching `pick`, facing it. */
async function facing(g, { pick = () => true, u = 0, dist = 1.5, y = 0, dx = 0 } = {}) {
  return g.run(async ({ u, dist, y, dx, pick }) => {
    const { LEDGE_FACES } = await import('/src/world/ledges.ts');
    const face = LEDGE_FACES.find(new Function('f', `return (${pick})(f)`));
    const half = face.width / 2 - 1.5;
    // 'clear': the end of the wall furthest from the balcony, so nothing blocks the camera.
    const uu = u === 'balcony' ? face.balconyU : u === 'beforeBalcony' ? face.balconyU - 2 : u === 'clear' ? (face.balconyU > 0 ? -half : half) : u === 'end' ? half - 1.5 : u;
    const x = face.origin.x + face.along.x * uu + face.normal.x * dist;
    const z = face.origin.z + face.along.z * uu + face.normal.z * dist;
    const yaw = Math.atan2(-face.normal.x, -face.normal.z);
    window.__khanjar.player.teleport(x + dx, y, z, yaw);
    return { id: face.buildingId, u: uu };
  }, { u, dist, y, dx, pick: String(pick) });
}

const base = { world: true, side: -Math.PI * 0.5, distance: 3.4, width: 340, lookUp: 1.7 };
const streetFace = (f) => f.buildingId === 'b11' && f.normal.x === 1;
const b13Face = (f) => f.buildingId === 'b13' && f.normal.x === 1;
const balconyFace = (f) => f.balconyU !== null && f.kind === 'street' && f.rows.length > 3;

/** The same scene from the side, from behind (`-back`) and from three quarters behind (`-3q`). */
const views = (name, scenario) => Object.fromEntries(
  [['', scenario.side], ['-back', Math.PI], ['-3q', -Math.PI * 0.78]].map(([suffix, side]) => [name + suffix, { ...scenario, side }]),
);

/** The fort's curtain wall: a drip course, then plain string courses 1.26 m apart up to 14 m, with nothing before it. */
const curtain = (g) => facing(g, { pick: (f) => f.buildingId === 'fw-s1', u: 0, dist: 1.2 });
const bigWall = {
  ...base, setup: curtain, keys: ['KeyW', 'Space'], view: 3.1, distance: 7, lookUp: 1.3, width: 640, height: 960, step: 0.25, cols: 6,
  from: (p) => p.position.y > 3.3, // on the first string course, about to reach for the next
};

/** A street front without a balcony to hide him: a chhajja, courses 0.9 m apart and a parapet. */
const street = (g) => facing(g, { pick: (f) => f.buildingId === 'b31' && f.normal.x === 1, dist: 1.2, u: 0 });
/** Changes the keys held at some pictures of the sheet: { picture: { lift: [...], press: [...] } }. */
const changeKeys = (changes) => async (g, i) => {
  for (const key of changes[i]?.lift ?? []) await g.page.keyboard.up(key);
  for (const key of changes[i]?.press ?? []) await g.page.keyboard.down(key);
};
const CLIMB_UP = ['KeyW', 'Space'];
/** Up to a string course, the keys let go; then a walk along it with `key`, and a rest. */
const alongCourse = (key) => ({
  ...bigWall, frames: 18, release: (p) => p.position.y > 3.5,
  during: changeKeys({ 6: { press: [key] }, 14: { lift: [key] } }),
});
/** The same under a deep chhajja, where his legs hang. */
const alongChhajja = (key) => ({
  ...base, setup: (g) => facing(g, { pick: streetFace, dist: 1.2, u: 'clear' }), keys: CLIMB_UP, view: 3.1,
  from: (p) => p.position.y > 1.55, // at the chhajja: let go now, or he climbs on over it
  distance: 7, lookUp: 1.2, width: 640, height: 800, step: 0.25, cols: 6, frames: 14,
  release: (p) => p.position.y > 1.4, during: changeKeys({ 3: { press: [key] }, 10: { lift: [key] } }),
});

/** On the roof of that front, a few steps from the parapet and facing the street, clear of awnings and planks. */
const roofEdge = (g) => g.run(async () => {
  const { LEDGE_FACES } = await import('/src/world/ledges.ts');
  const face = LEDGE_FACES.find((f) => f.buildingId === 'b31' && f.normal.x === 1);
  const [x, z] = [face.origin.x - face.normal.x * 1.6, face.origin.z - face.normal.z * 1.6];
  window.__khanjar.player.teleport(x, face.top, z, Math.atan2(face.normal.x, face.normal.z));
});
/** The keys are let go once he is on his way over, so that he stays hanging at the end. */
const lower = {
  ...base, setup: roofEdge, still: true, keys: ['ShiftLeft', 'KeyW', 'KeyC'], release: (p) => p.mode === 'climb',
  lead: 0.1, frames: 26, cols: 6, width: 480, height: 640, lookUp: 0.5, distance: 6, view: 3.6,
};

/** Scrambling up onto a market stall, then leaping for the sunshade over it. */
const stall = { ...base, distance: 6, setup: (g) => g.run(() => window.__khanjar.player.teleport(-2.3, 0, -24, -Math.PI / 2)),
  keys: ['KeyW', 'Space'], lead: 0.2, cols: 6, width: 300,
  // The first jump press scrambles up onto the stall; a second one leaps for the chhajja.
  during: async (g, i) => {
    if (i === 5) await g.page.keyboard.up('Space');
    if (i === 6) await g.page.keyboard.down('Space');
  } };

export const CLIMB_SCENARIOS = {
  /** One reach up to a string course, then the keys are let go and he hangs there. */
  ...views('wallhang', { ...bigWall, frames: 18, release: (p) => p.position.y > 3.5 }),
  /** Climbs without a stop, course after course. */
  ...views('wallreach', { ...bigWall, frames: 14 }),
  /** The same, free-running (Shift). */
  ...views('wallrun', { ...bigWall, keys: ['ShiftLeft', 'KeyW', 'Space'], frames: 14 }),
  /** Into the clip-played climb and out of it: up onto the chhajja, course by course, and over the parapet. */
  ...views('wallup', { ...bigWall, setup: street, frames: 20, from: (p) => p.position.y > 0.5 }),
  /** Hand over hand along a course, to the right and to the left. */
  ...views('shimmy', alongCourse('KeyD')),
  ...views('shimmyleft', alongCourse('KeyA')),
  /** With the talwar drawn: up to a course, along it, let go, and down on his feet. */
  ...views('armed', {
    ...bigWall, setup: async (g) => { await curtain(g); await g.page.keyboard.press('KeyQ'); },
    from: null, lead: 0.25, frames: 24, cols: 8, release: (p) => p.position.y > 3.5,
    during: changeKeys({ 12: { press: ['KeyD'] }, 15: { lift: ['KeyD'] }, 17: { press: ['KeyC'] }, 18: { lift: ['KeyC'] } }),
  }),
  /** From the top course over the parapet, and standing on the roof. */
  ...views('overtop', { ...bigWall, setup: street, from: (p) => p.position.y > 5.7, step: 0.08, frames: 28, view: 3.3, distance: 3.5 }),
  /** On a stall's awning: standing by the house, a walk to its lip, and back. */
  awning: {
    ...base, setup: (g) => g.run(() => window.__khanjar.player.teleport(-3.8, 3, -24, -Math.PI / 2)), still: true,
    side: Math.PI / 2, distance: 4.5, ahead: -0.6, lookUp: 0.4, view: 2.2, width: 520, height: 440, lead: 0.8, step: 0.2, cols: 6,
    frames: 18, during: changeKeys({ 2: { press: ['KeyS'] }, 7: { lift: ['KeyS'] }, 10: { press: ['KeyW'] }, 15: { lift: ['KeyW'] } }),
  },
  /** To and fro without letting go between: the other key held while he is still on his way. */
  ...views('shimmyturn', { ...alongCourse('KeyD'), during: changeKeys({ 6: { press: ['KeyD'] }, 10: { lift: ['KeyD'], press: ['KeyA'] }, 15: { lift: ['KeyA'] } }) }),
  ...views('shimmyfree', alongChhajja('KeyD')),
  /** Climbs, steps aside along a course, and climbs on. */
  ...views('wallaside', { ...bigWall, frames: 18, during: changeKeys({ 4: { lift: CLIMB_UP, press: ['KeyD'] }, 10: { lift: ['KeyD'], press: CLIMB_UP } }) }),
  /** Climbs, then straight back down. */
  ...views('walldown', { ...bigWall, frames: 16, during: changeKeys({ 6: { lift: CLIMB_UP, press: ['KeyS'] } }) }),
  catch: { ...base, setup: (g) => facing(g, { pick: streetFace, dist: 1.3 }), keys: ['KeyW'], lead: 0.02,
    during: async (g, i) => { if (i === 0) await g.page.keyboard.press('Space'); } },
  /** Catches the chhajja, then lets the keys go: the pose held while hanging. */
  hang: { ...base, setup: (g) => facing(g, { pick: streetFace, dist: 1.2, u: 'clear' }), keys: ['KeyW', 'Space'], lead: 0.9,
    during: async (g, i) => { if (i === 0) for (const k of ['KeyW', 'Space']) await g.page.keyboard.up(k); } },
  /** Climbs to a plain string course, then lets the keys go: the hold pose on the stone (side, behind, three quarters). */
  ...views('hangband', { ...base, setup: (g) => facing(g, { pick: streetFace, dist: 1.2, u: 'clear' }), keys: ['KeyW', 'Space'], lead: 2.1, lookUp: 1.4, width: 300,
    during: async (g, i) => { if (i === 0) for (const k of ['KeyW', 'Space']) await g.page.keyboard.up(k); } }),
  /** Free-run down: Shift + C walking off the roof edge lowers over the parapet into a hang, then climbs down. */
  lower,
  /** The same from out over the street: his back, once he has turned to the wall. */
  'lower-back': { ...lower, side: 0, distance: 4 },
  /** Hanging on the lintel course left of the balcony: D + Space leaps the gap to the far run. */
  leap: { ...base, distance: 6.5, cols: 6, width: 320, lookUp: 1.4, setup: (g) => facing(g, { pick: balconyFace, u: 'beforeBalcony', dist: 1.2 }),
    keys: ['KeyW', 'Space', 'ShiftLeft'], lead: 1.45,
    during: async (g, i) => {
      if (i === 0) for (const k of ['KeyW', 'Space', 'ShiftLeft']) await g.page.keyboard.up(k);
      if (i === 3) { await g.page.keyboard.down('KeyD'); await g.page.keyboard.press('Space'); }
    } },
  /** Shimmying to the end of the lintel course on b13 wraps round the corner onto the next wall. */
  wrap: { ...base, distance: 5, cols: 6, width: 320, lookUp: 1.3, setup: (g) => facing(g, { pick: b13Face, u: 'end', dist: 1.2 }),
    keys: ['KeyW', 'Space'], lead: 0.75,
    during: async (g, i) => {
      if (i === 0) for (const k of ['KeyW', 'Space']) await g.page.keyboard.up(k);
      if (i === 2) await g.page.keyboard.down('KeyD');
    } },
  /** Hanging on the lintel course: S + Space kicks off the wall backwards. */
  eject: { ...base, distance: 5.5, cols: 6, width: 320, lookUp: 1.3, setup: (g) => facing(g, { pick: streetFace, u: 'clear', dist: 1.2 }),
    keys: ['KeyW', 'Space'], lead: 0.75,
    during: async (g, i) => {
      if (i === 0) for (const k of ['KeyW', 'Space']) await g.page.keyboard.up(k);
      if (i === 8) { await g.page.keyboard.down('KeyS'); await g.page.keyboard.press('Space'); }
    } },
  /** Free-run down at a roof edge with no ledges: steps off and rolls out of the drop. */
  hop: { ...base, distance: 5.5, cols: 6, width: 320, lookUp: 3.5, setup: (g) => g.run(() => window.__khanjar.player.teleport(-13.4, 7, -20, -Math.PI / 2)),
    keys: ['ShiftLeft', 'KeyW', 'KeyC'], lead: 0.2 },
  /** The fort's curtain wall (plain drip course and string courses, no bazaar clutter): feet must find the wall. */
  fortclimb: { ...base, distance: 5, cols: 6, width: 320, lookUp: 1.6, setup: (g) => facing(g, { pick: (f) => f.buildingId === 'fw-s1', u: 0, dist: 1.2 }),
    keys: ['KeyW', 'Space'], lead: 0.1, lookUp: 2.2 },
  chain: { ...base, setup: (g) => facing(g, { pick: streetFace, dist: 1.2, u: 'clear' }), keys: ['KeyW', 'Space'], lead: 0.2, distance: 5, lookUp: 1.2, cols: 6, width: 300 },
  sunshade: { ...base, setup: (g) => facing(g, { pick: streetFace, dist: 1.2, u: 'clear' }), keys: ['KeyW', 'Space'], lead: 0.8, cols: 6, width: 280 },
  balcony: { ...base, distance: 6, cols: 6, width: 300, lookUp: 1.5, setup: (g) => facing(g, { pick: balconyFace, u: 'balcony', dist: 1.2 }), keys: ['KeyW', 'Space'], lead: 0.4 },
  mantle: { ...base, cols: 6, width: 300, setup: (g) => facing(g, { pick: streetFace, dist: 1.2 }), keys: ['KeyW', 'Space'], lead: 2.3 },
  stall,
  'stall-back': { ...stall, side: Math.PI },
};
