// The fort road and the fort: walk through the gate, climb the curtain wall, walk the rampart round over
// the gatehouse, take the stairs, step onto the hall, and watch the garrison patrol and keep to its walks.
// Then the buildings: every ground door walks through, every building climbs to its roof, the stairs and the
// culvert pass, the postern opens, and colliders hold the visuals' extents (sampled from the fort kit).
import { createServer } from 'vite';
import { bootGame } from './harness.mjs';

const WEST = -Math.PI / 2;
const NORTH = 0;
const EAST = Math.PI / 2;
const RAMPART = 14;
/** Guard indices: four in the bazaar, then the fort garrison in FORT_PATROLS order. */
const FORT = { gate: 4, sentry: 5, rampartEast: 6, rampartNorth: 7, courtyard: 8 };

const game = await bootGame();
const { check, run, page } = game;
await game.begin();
await game.setInvulnerable(true);
const at = (x, y, z, yaw) => run(([x, y, z, yaw]) => window.__khanjar.player.teleport(x, y, z, yaw), [x, y, z, yaw]);
const guard = (i) => run((i) => {
  const g = window.__khanjar.mission.guards[i];
  return { x: g.position.x, y: g.position.y, z: g.position.z, state: g.state };
}, i);

// The road: from the bazaar's cross lane west to the gate, and through the passage into the courtyard. Who may go
// in is gates.e2e's business: here the sentry raises no alarm at a man with no load.
await run((i) => { window.__khanjar.mission.guards[i].alert = () => undefined; }, FORT.sentry);
await at(-26, 0, 0, WEST);
await game.waitGame(0.3);
const road = await game.holdUntil(['ShiftLeft', 'KeyW'], (s) => s.x < -70, 14);
check('the cross lane runs on west to the fort gate', road.x < -70 && road.y < 0.05, road);
const inside = await game.holdUntil(['ShiftLeft', 'KeyW'], (s) => s.x < -84, 8);
check('the gate passage leads into the courtyard', inside.x < -84 && inside.y < 0.05, inside);
await run((i) => { delete window.__khanjar.mission.guards[i].alert; }, FORT.sentry);

// Climb the east curtain wall from the maidan.
await at(-72.8, 0, 16, WEST);
await game.waitGame(0.3);
await page.keyboard.down('ShiftLeft');
await page.keyboard.down('Space');
await page.keyboard.down('KeyW');
await game.until((s) => s.mode === 'climb' && s.y > 4, 6);
// With the keys held he is on the walk for about a second before he runs on down into the ward: the picture is taken
// alongside, because on a busy machine it alone takes longer than that.
const picture = game.shot('fort-climb.png');
const topped = await game.until((s) => s.onRoof && Math.abs(s.y - RAMPART) < 0.05, 14);
await picture;
for (const k of ['KeyW', 'Space', 'ShiftLeft']) await page.keyboard.up(k);
check('the outer curtain wall climbs to the wall walk', topped.onRoof && Math.abs(topped.y - RAMPART) < 0.05, topped);

// Walk the east rampart from south to north, over the gate towers and the gatehouse.
await at(-76, RAMPART, -20, NORTH);
await game.waitGame(0.3);
await run(() => {
  window.__lowest = Infinity;
  const p = window.__khanjar.player;
  const update = p.update.bind(p);
  p.update = (dt) => { update(dt); window.__lowest = Math.min(window.__lowest, p.position.y); };
});
const walked = await game.holdUntil(['ShiftLeft', 'KeyW'], (s) => s.z > 20, 14);
const lowest = await run(() => window.__lowest);
check('the wall walk runs unbroken over the gate', walked.z > 20 && lowest > RAMPART - 0.05, { walked, lowest });
await game.shot('fort-rampart.png');

// The dog-leg stair inside the north wall: flight A west to the landing, step round onto flight B, east to the walk.
await at(-87.5, 0, 22.2, WEST);
await game.waitGame(0.3);
const landing = await game.holdUntil(['KeyW'], (s) => s.x < -99.4, 14);
check('flight A of the north stair climbs to the landing', landing.x < -99.4 && Math.abs(landing.y - 7.2) < 0.05, landing);
await at(-98.0, 7.2, 24.2, EAST);
await game.waitGame(0.3);
const climbedStairs = await game.holdUntil(['KeyW'], (s) => s.y > RAMPART - 0.05, 18);
check('flight B of the north stair climbs to the wall walk', climbedStairs.y > RAMPART - 0.05 && climbedStairs.mode === 'ground', climbedStairs);

// The hall's plinth is two steps up.
await at(-112, 0, -8.6, NORTH);
await game.waitGame(0.3);
const plinth = await game.holdUntil(['KeyW'], (s) => s.y > 0.85, 3);
check('the hall plinth steps up', Math.abs(plinth.y - 0.88) < 0.05, plinth);

// The daftar's roof is 1.7 m over the west wing's: running at it with Shift alone, he pulls himself up by its parapet.
await at(-163.7, 6, 10.2, NORTH);
await game.waitGame(0.3);
await run(async () => {
  const { events } = await import('/src/core/events.ts');
  window.__grips = 0;
  events.on('grip', () => { window.__grips++; });
});
const setOff = await game.noteSetOff();
const higher = await game.holdUntil(['ShiftLeft', 'KeyW'], (s) => s.y > 7.65 && s.mode === 'ground', 5);
const took = higher.t - (await setOff());
check('a run at the next roof up, 1.7 m higher, goes on over its parapet by the hands', higher.onRoof && higher.z > 11 && took < 2.2,
  { higher, took: took.toFixed(2) });
check('both hands take the parapet', (await run(() => window.__grips)) === 2);

// Beyond the fort lies the river: he walks over the bank, wades a few paces and is stopped by deep water, not by air.
await at(-174, 0, 36, WEST);
await game.waitGame(0.3);
const wading = await game.holdUntil(['KeyW'], (s) => s.x < -193.5, 9);
check('the river can be waded to its deep water and no further', wading.x < -193.5 && wading.x > -194.2 && wading.y < 0.05, wading);

// ---- The buildings -------------------------------------------------------------------------------------------
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { BLOCKS } = await vite.ssrLoadModule('/src/world/fortBlocks.ts');
const { SIDES, NORMALS, thickOf, DOOR } = await vite.ssrLoadModule('/src/world/fortBuild.ts');
const { FORT_PLAN } = await vite.ssrLoadModule('/src/world/fortPlan.ts');
const { fortKit } = await vite.ssrLoadModule('/src/world/fortModel.ts');
const { FORT_BOUNDS, POSTERN, CULVERT } = await vite.ssrLoadModule('/src/world/fortLayout.ts');
const yawOf = (dx, dz) => Math.atan2(dx, dz);

// Nobody stands in a doorway while the doors are tried, as the men of the dark hall and the magazine would.
await run((keep) => window.__khanjar.mission.guards.forEach((g, i) => {
  if (i < 4 || keep.includes(i)) return;
  g.position.set(300 + i * 3, 0, 300);
  g.update = () => undefined; // setInvulnerable gives it back
}), Object.values(FORT));

/** Walks through every ground-level door from 2.2 m outside to 1.2 m past the wall. */
const stuck = [];
for (const b of BLOCKS) {
  for (const side of SIDES) {
    for (const d of b[side].doors ?? []) {
      if (d.y0) continue;
      const n = NORMALS[side];
      const edge = n.x ? (n.x > 0 ? b.x1 : b.x0) : (n.z > 0 ? b.z1 : b.z0);
      const t = b[side].wall ? thickOf(b) : 0;
      const [sx, sz] = n.x ? [edge + n.x * 2.2, d.at] : [d.at, edge + n.z * 2.2];
      await at(sx, 0, sz, yawOf(-n.x, -n.z));
      await game.waitGame(0.15);
      const inside = (p) => (n.x ? -(p.x - edge) * n.x : -(p.z - edge) * n.z) > t + 0.6;
      const end = await game.holdUntil(['KeyW'], inside, 3.5);
      if (!inside(end) || Math.abs(end.y) > 0.1) stuck.push(`${b.id}.${side}@${d.at} ended ${end.x.toFixed(1)},${end.z.toFixed(1)}`);
    }
  }
}
check('every room door can be walked through', stuck.length === 0, stuck);

// Stairs inside: the barracks to its dormitory floor, the daftar wing to its gallery.
for (const [name, x, z, yaw] of [['barracks', -119.5, -16.6, Math.PI], ['daftar wing', -139.2, 14.9, NORTH]]) {
  await at(x, 0, z, yaw);
  await game.waitGame(0.2);
  const up = await game.holdUntil(['KeyW'], (p) => p.y > 3.8, 6);
  check(`the ${name} stairs climb to the upper floor`, up.y > 3.8 && up.y < 4.1, up);
}

// The sluice culvert: crawl under the south wall from the ditch outside into the stable yard.
await at(CULVERT.x, 0, FORT_BOUNDS.south - 3, NORTH);
await game.waitGame(0.2);
const crawl = await game.holdUntil(['KeyW'], (p) => p.z > -23.5, 10);
check('the culvert passes under the south wall into the stable yard', crawl.z > -23.5 && crawl.y < 0.1, crawl);

// The postern: shut until the mission lifts its door, then a way out and in.
await at(POSTERN.x, 0, FORT_BOUNDS.north - 2, NORTH);
await game.waitGame(0.2);
const shut = await game.holdUntil(['KeyW'], (p) => p.z > FORT_BOUNDS.north + 1, 4);
check('the postern is a closed door until opened', shut.z < FORT_BOUNDS.north && shut.z > FORT_BOUNDS.north - 1.5, shut);
await run(() => window.__khanjar.collision.remove('fort-postern').length);
await at(POSTERN.x, 0, FORT_BOUNDS.north - 2, NORTH);
const out = await game.holdUntil(['KeyW'], (p) => p.z > FORT_BOUNDS.north + 1.5, 4);
check('the postern lets a runner out once opened', out.z > FORT_BOUNDS.north + 1.5, out);

// Every building climbs to its roof by the string courses on its marked face.
const failures = [];
for (const b of BLOCKS) {
  const side = SIDES.find((s) => b[s].wall && b[s].climb);
  const n = NORMALS[side];
  const edge = n.x ? (n.x > 0 ? b.x1 : b.x0) : (n.z > 0 ? b.z1 : b.z0);
  const mid = n.x ? (b.z0 + b.z1) / 2 : (b.x0 + b.x1) / 2;
  const doors = (b[side].doors ?? []).map((d) => d.at);
  // Climb at the wall's quarter point furthest from its doors.
  const span = n.x ? [b.z0 + 1.5, b.z1 - 1.5] : [b.x0 + 1.5, b.x1 - 1.5];
  const u = [span[0], mid, span[1]].sort((p, q) => Math.min(...doors.map((v) => Math.abs(v - q)), 9) - Math.min(...doors.map((v) => Math.abs(v - p)), 9))[0];
  const [px, pz] = n.x ? [edge + n.x * 0.45, u] : [u, edge + n.z * 0.45];
  await at(px, 0, pz, yawOf(-n.x, -n.z));
  await game.waitGame(0.3);
  for (const k of ['ShiftLeft', 'Space', 'KeyW']) await page.keyboard.down(k);
  const top = await game.until((p) => p.onRoof && Math.abs(p.y - b.h) < 0.1, 16);
  for (const k of ['KeyW', 'Space', 'ShiftLeft']) await page.keyboard.up(k);
  if (!(top.onRoof && Math.abs(top.y - b.h) < 0.1)) failures.push(`${b.id}.${side} reached y=${top.y.toFixed(1)} of ${b.h}`);
  await game.waitGame(0.5);
}
check('every building climbs to its roof', failures.length === 0, failures);

// Colliders hold what is drawn: sample the kit's solid pieces and ask the live collision world about their centres.
const pieces = fortKit().pieces.filter((p) => p.hit !== 'none');
const stride = Math.ceil(pieces.length / 150);
const probes = pieces.filter((_, i) => i % stride === 0).map((p) => ({ tag: p.tag, c: [(p.box[0] + p.box[3]) / 2, (p.box[1] + p.box[4]) / 2, (p.box[2] + p.box[5]) / 2], box: p.box }));
const missing = await run((probes) => probes.filter(({ box }) => !window.__khanjar.collision.colliders.some((k) => Math.abs(k.box.min.x - box[0]) < 1e-6 && Math.abs(k.box.max.y - box[4]) < 1e-6 && Math.abs(k.box.max.z - box[5]) < 1e-6)).map((p) => p.tag), probes);
check('colliders match the drawn pieces', missing.length === 0 && probes.length > 100, { probes: probes.length, missing });
await vite.close();

// The garrison: rampart guards patrol at height and never step off; the courtyard guard walks his round.
await at(-20, 0, 38, NORTH);
// Distance walked (sampled), not displacement: the gate guard paces a short beat.
let last = await Promise.all(Object.values(FORT).map(guard));
const moved = last.map(() => 0);
for (let t = 0; t < 10; t++) {
  await game.waitGame(0.5);
  const now = await Promise.all(Object.values(FORT).map(guard));
  now.forEach((g, i) => { moved[i] += Math.hypot(g.x - last[i].x, g.z - last[i].z); });
  last = now;
}
const after = last;
// The sentry holds the gate, and the courtyard man waits at the well for a man to come near enough to hear the word.
const kept = [FORT.sentry, FORT.courtyard];
const paced = moved.filter((_, i) => !kept.includes(i + 4));
const stood = moved[FORT.sentry - 4];
check('fort guards patrol', paced.every((m) => m > 3), moved.map((m) => m.toFixed(1)));
const relief = after[FORT.courtyard - 4];
check('the courtyard man waits by the well', Math.hypot(relief.x + 93.2, relief.z + 10.6) < 1.5, relief);
check('the sentry keeps his post at the gate', stood < 1, stood.toFixed(2));
check('rampart guards walk the wall walk', [FORT.rampartEast, FORT.rampartNorth].every((i) => Math.abs(after[i - 4].y - RAMPART) < 0.05),
  after.map((g) => g.y.toFixed(2)));
// Sent after a point out on the maidan, he goes as far as the wall walk (bastions jut out past the wall face) and no further.
await run((i) => window.__khanjar.mission.guards[i].alert({ x: -60, z: 2 }), FORT.rampartEast);
await game.waitGame(5);
const alerted = await guard(FORT.rampartEast);
check('an alerted rampart guard stops at the edge instead of walking off', Math.abs(alerted.y - RAMPART) < 0.05 && alerted.x > -78 && alerted.x < -71.5, alerted);

// A gate guard sees a player standing in the road before him.
await game.setInvulnerable(false);
await game.restart();
await at(-70.5, 0, -16, NORTH);
const spotted = await game.until(() => false, 4).then(() => run(() => window.__khanjar.mission.guards[4].detection));
check('gate guards notice a player in front of them', spotted > 0, spotted.toFixed(2));

// The whole garrison, roused, finds its way to a player in the palace court: through gates, round walls and
// down the stair. The south-wall lookout only has to be well on his way: he must go the long way round the rampart.
await game.setInvulnerable(true, { blind: false });
await game.restart();
const roused = await run(() => new Promise((done) => {
  const { mission: m, player: p } = window.__khanjar;
  p.teleport(-140, 0, 3, 0);
  const melee = m.guards.filter((g, i) => i >= 4 && g.archetype !== 'archer');
  for (const g of melee) g.fighter.beginAttack = () => false;
  const lookout = melee.find((g) => g.position.z < -20 && g.position.y > 10);
  const from = lookout.position.clone();
  const waiting = new Set(melee.filter((g) => g !== lookout));
  const started = performance.now();
  const tick = () => {
    for (const g of melee) if (g.state !== 'alert') g.alert({ x: p.position.x, y: p.position.y, z: p.position.z });
    for (const g of waiting) if (g.position.distanceTo(p.position) < 10) waiting.delete(g);
    const seconds = (performance.now() - started) / 1000;
    const lookoutCame = lookout.position.distanceTo(from);
    if ((waiting.size || lookoutCame <= 30) && seconds < 40) return requestAnimationFrame(tick);
    done({ seconds: +seconds.toFixed(1), late: [...waiting].map((g) => g.position.toArray().map(Math.round)), lookoutCame: +lookoutCame.toFixed(1) });
  };
  tick();
}));
check('a roused garrison finds its way to the palace court', roused.late.length === 0 && roused.lookoutCame > 30, roused);
const balks = await run(async () => (await import('/src/ai/pathfinder.ts')).pathfinderFor(window.__khanjar.collision).balks);
check('no guard stood stuck where the planner saw a clear way', balks === 0, { balks });

check('no page errors', game.errors.length === 0, game.errors.join('\n'));
process.exit((await game.finish()) ? 1 : 0);
