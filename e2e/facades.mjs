// Climbs the town's facades for the parkour suite: every one of them in the page without drawing, at the game's own step,
// which takes seconds where the same climbs in real time took ten minutes; and a few with frames, camera and all.

const STEP = 1 / 60;
/** Facades climbed before the page may draw again. */
const BATCH = 20;
const KEYS = ['ShiftLeft', 'Space', 'KeyW'];
/** How near the top he has to stand, m: a lower roof beside the facade does not count. */
const LEVEL = 0.05;
/** Seconds of play he has for one climb. */
const LIMIT = 9;

/** The town's climbable facades, as plain data. */
export const readFacades = (run) => run(async () => {
  const [{ LEDGE_FACES }, { BUILDINGS }, { FORT_CLIMBS }] = await Promise.all([import('/src/world/ledges.ts'), import('/src/world/layout.ts'), import('/src/world/fortClimbs.ts')]);
  const [bazaar, fort] = [new Set(BUILDINGS.map((b) => b.id)), new Set(FORT_CLIMBS.map((c) => c.spec.id))];
  return LEDGE_FACES.map((f) => ({
    id: f.buildingId, n: f.normal, o: f.origin, a: f.along, w: f.width, balconyU: f.balconyU, top: f.top,
    quarter: bazaar.has(f.buildingId) ? 'bazaar' : fort.has(f.buildingId) ? 'fort' : 'city',
  }));
});

/** Where along a facade he tries it, in turn: at its balcony or middle, then a quarter of its width to either side. */
const tries = (f) => [f.balconyU ?? 0, f.w / 4, -f.w / 4];
const nameOf = (f) => `${f.id} (${f.n.x},${f.n.z})`;

/** Two facades each of the bazaar, the fort and the new quarters. */
export const sixOf = (faces) => ['bazaar', 'fort', 'city'].flatMap((quarter) => {
  const there = faces.filter((f) => f.quarter === quarter);
  return [there[Math.floor(there.length / 4)], there[Math.floor((there.length * 3) / 4)]];
});

export function facadeClimbs(game) {
  const { run } = game;
  const stand = (f, u, dist) => run(([f, u, dist]) => window.__khanjar.player.teleport(
    f.o.x + f.a.x * u + f.n.x * dist, 0, f.o.z + f.a.z * u + f.n.z * dist, Math.atan2(-f.n.x, -f.n.z)), [f, u, dist]);

  /** In real time: stands `dist` m off the wall at `u`, facing it, and holds free-run up until on the roof (or `seconds` pass). */
  async function climbFrom(f, u, seconds = LIMIT, dist = 1.2) {
    await game.freshStalk();
    await stand(f, u, dist);
    await game.waitGame(0.25);
    const s = await game.holdUntil(KEYS, (p) => p.onRoof, seconds);
    return s.onRoof && Math.abs(s.y - f.top) < LEVEL;
  }

  /** The names of those of `faces` he cannot climb in real time. */
  async function stuckOn(faces) {
    const stuck = [];
    for (const f of faces) {
      let ok = false;
      for (const u of tries(f)) if (!ok) ok = await climbFrom(f, u);
      if (!ok) stuck.push(nameOf(f));
    }
    return stuck;
  }

  /** The same without drawing: the page steps him itself, the mission stands still, and no frame passes between two steps. */
  async function stuckUndrawn(faces) {
    const stuck = [];
    for (let i = 0; i < faces.length; i += BATCH) {
      const batch = faces.slice(i, i + BATCH);
      const reached = await run(([climbs, KEYS, STEP, LEVEL, LIMIT]) => {
        const { player } = window.__khanjar;
        const { input } = player.ctx;
        const send = (type) => { for (const code of KEYS) window.dispatchEvent(new KeyboardEvent(type, { code })); };
        const play = (seconds, arrived) => {
          for (let t = 0; t < seconds; t += STEP) {
            player.update(STEP);
            input.endFrame();
            if (arrived?.()) return true;
          }
          return false;
        };
        return climbs.map(({ f, tries }) => tries.some((u) => {
          player.teleport(f.o.x + f.a.x * u + f.n.x * 1.2, 0, f.o.z + f.a.z * u + f.n.z * 1.2, Math.atan2(-f.n.x, -f.n.z));
          play(0.25);
          send('keydown');
          const up = play(LIMIT, () => player.onRoof);
          send('keyup');
          return up && Math.abs(player.position.y - f.top) < LEVEL;
        }));
      }, [batch.map((f) => ({ f, tries: tries(f) })), KEYS, STEP, LEVEL, LIMIT]);
      stuck.push(...batch.filter((_, k) => !reached[k]).map(nameOf));
    }
    return stuck;
  }

  /** Takes the holds off one facade while `during` runs. */
  async function without(f, during) {
    const change = (away) => run(async ([id, x, z, away]) => {
      const { LEDGE_FACES } = await import('/src/world/ledges.ts');
      if (!away) return void LEDGE_FACES.splice(window.__bared.at, 0, window.__bared.face);
      const at = LEDGE_FACES.findIndex((g) => g.buildingId === id && g.normal.x === x && g.normal.z === z);
      window.__bared = { at, face: LEDGE_FACES.splice(at, 1)[0] };
    }, [f.id, f.n.x, f.n.z, away]);
    await change(true);
    try { return await during(); } finally { await change(false); }
  }

  return { climbFrom, stuckOn, stuckUndrawn, without };
}
