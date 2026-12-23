// The city beyond the bazaar, played one part at a time: its quarters are walked along their own lanes, climbed by the
// handholds the player sees, crossed by their planks, found full of people and guards, and closed at the edge of the world.
// `node e2e/map.e2e.mjs <part> [lanes]`: mohalla, north, square, river, west or garden. Parts share nothing and each takes
// about a minute, so give the browser slot back between them. `lanes` runs every other lane of the part, both ways,
// instead. With no part named, all of them run in turn, each in its own process.
import { spawnSync } from 'node:child_process';
import { bootGame } from './harness.mjs';

/** What each part plays. Planks belong to the part whose ground they start on: `ground` is [x0, z0, x1, z1]. */
const PARTS = {
  mohalla: {
    quarters: ['mohalla'], climbs: ['mh-smith'], ground: [-60, -130, 34, -36], edges: [['south, behind the mohalla', [-17, -117.8], [-17, -150]]],
  },
  north: {
    quarters: ['northside'], climbs: [], ground: [-116, 36, 29, 140],
    edges: [['north, along the city road', [-58, 131], [-58, 160]], ['north, over a garden wall', [16, 134], [16, 160]]],
  },
  square: {
    quarters: ['square', 'mansion', 'ghat'], climbs: ['tripolia-0', 'mansion-gate-0', 'mn-south'], ground: [-190, 36, -116, 140],
    edges: [['east, into the river', [-180, 113], [-230, 113]]], watch: true,
  },
  river: { quarters: ['strand', 'nakhas', 'marble'], climbs: ['my-house'], ground: [-190, -130, -60, 36], edges: [['south, by the ravines', [-90, -124], [-90, -150]]] },
  west: {
    quarters: ['sarai', 'fields'], climbs: ['sarai-gate-0'], ground: [27, -36, 104, 36],
    edges: [['west, past the toll bar', [96, -42], [120, -42]], ['west, over the thorns', [98, -90], [130, -90]], ['south, over the fields', [90, -122], [90, -150]]],
  },
  garden: { quarters: ['katra', 'garden'], climbs: ['garden-gate-1', 'gd-s2'], ground: [29, 36, 104, 140], edges: [['west, by the garden wall', [97, 88], [130, 88]]] },
};
/** A part that runs past this many seconds has failed. */
const LIMIT = 150;
const KEEP_RIGHT_OF_WAY = 1.4;
/** Long walks are played this much faster: steps no longer than the game itself takes at 30 frames a second. */
const BRISK = 2;

const [name, only] = process.argv.slice(2);
if (!name) process.exit(Object.keys(PARTS).filter((p) => spawnSync(process.execPath, [import.meta.filename, p], { stdio: 'inherit' }).status !== 0).length ? 1 : 0);
const part = PARTS[name];
if (!part) throw new Error(`no part called ${name}: ${Object.keys(PARTS).join(', ')}`);

const game = await bootGame({ limit: LIMIT });
const { check, page, run } = game;
page.setDefaultTimeout(20_000);
const yawTo = (from, to) => Math.atan2(to[0] - from[0], to[1] - from[1]);
const at = (x, y, z, yaw = 0) => run(([x, y, z, yaw]) => window.__khanjar.player.teleport(x, y, z, yaw), [x, y, z, yaw]);
const pace = (scale) => run((scale) => { window.__khanjar.timeScale = scale; }, scale);

/** Runs from point to point as a player would, keeping the camera on the next one; returns where he got stuck, if he did. */
async function follow(points) {
  await at(points[0][0], 0, points[0][1], yawTo(points[0], points[1]));
  await game.waitGame(0.2);
  await pace(BRISK);
  let stuck = null;
  for (const to of points.slice(1)) {
    const reached = await run(([to, near]) => new Promise((done) => {
      const p = window.__khanjar.player;
      const away = () => Math.hypot(p.position.x - to[0], p.position.z - to[1]);
      const end = window.__gameTime + away() / 2.5 + 3;
      const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
      for (const code of ['ShiftLeft', 'KeyW']) key('keydown', code);
      const steer = () => {
        const there = away() < near;
        if (!there && window.__gameTime < end) {
          p.camera.yaw = Math.atan2(to[0] - p.position.x, to[1] - p.position.z);
          return requestAnimationFrame(steer);
        }
        for (const code of ['KeyW', 'ShiftLeft']) key('keyup', code);
        done(there);
      };
      steer();
    }), [to, KEEP_RIGHT_OF_WAY]);
    if (!reached) {
      stuck = { going: to, ...(await whereHeStuck()) };
      break;
    }
  }
  await pace(1);
  return stuck;
}

/** Where he has been in the last seconds, and who stands near enough to be in his way. */
const whereHeStuck = () => run(() => {
  const { player, mission } = window.__khanjar;
  const { position } = player;
  const round = (p) => [p.x, p.y, p.z].map((v) => +v.toFixed(1));
  const people = [...mission.guards, ...mission.watch].filter((g) => g.position.distanceTo(position) < 3).map((g) => round(g.position));
  const trail = window.__trail.filter((_, i, all) => (all.length - i) % 40 === 0).slice(-14).map((s) => `${round(s).join(',')} ${s.mode} ${s.gait}`);
  return { stoppedAt: round(position), mode: player.mode, guardsNear: people, trail };
});

async function firstLanes(quarters) {
  for (const { id, name, paths } of quarters.filter((q) => q.paths.length > 0)) {
    await game.freshStalk();
    const stuck = await follow(paths[0]);
    check(`${name}: its first lane can be run from end to end`, stuck === null, stuck ?? '');
    await game.shot(`map-${id}.png`);
  }
}

async function otherLanes(quarters) {
  for (const { name, paths } of quarters) {
    for (const [i, path] of paths.entries()) {
      if (i === 0) continue;
      for (const way of [path, [...path].reverse()]) {
        await game.freshStalk();
        const stuck = await follow(way);
        check(`${name}: lane ${i + 1} can be run ${way === path ? 'out' : 'back'}`, stuck === null, stuck ?? '');
      }
    }
  }
}

async function upTheWalls(ids) {
  const climbs = await run(async (ids) => {
    const { LEDGE_FACES } = await import('/src/world/ledges.ts');
    return ids.map((id) => {
      const f = LEDGE_FACES.filter((l) => l.buildingId === id).sort((a, b) => b.width - a.width)[0];
      return f ? { id, x: f.origin.x, z: f.origin.z, nx: f.normal.x, nz: f.normal.z, ax: f.along.x, az: f.along.z, width: f.width } : { id };
    });
  }, ids);
  for (const c of climbs) {
    if (c.x === undefined) { check(`${c.id} has handholds`, false); continue; }
    await game.freshStalk();
    let best = { onRoof: false, y: 0 };
    // Doors, shops and shades break up a face: try a few places along it, as a player would.
    for (const u of [0.3, -0.3, 0, 0.42, -0.42]) {
      const [x, z] = [c.x + c.ax * c.width * u + c.nx * 1.6, c.z + c.az * c.width * u + c.nz * 1.6];
      await at(x, 0.3, z, Math.atan2(-c.nx, -c.nz));
      await game.waitGame(0.3);
      const up = await game.holdUntil(['ShiftLeft', 'Space', 'KeyW'], (s) => s.onRoof && s.y > 4, 9);
      if (up.y > best.y) best = up;
      if (up.onRoof && up.y > 4) break;
    }
    check(`${c.id} can be climbed to its roof`, best.onRoof && best.y > 4, best);
  }
}

async function overThePlanks(planks) {
  for (const [from, to, y] of planks) {
    await game.freshStalk();
    const yaw = yawTo(from, to);
    const [bx, bz] = [from[0] - Math.sin(yaw) * 0.8, from[1] - Math.cos(yaw) * 0.8];
    await at(bx, y + 0.5, bz, yaw);
    await game.waitGame(0.4);
    const over = await game.holdUntil(['KeyW'], (s) => Math.hypot(s.x - from[0], s.z - from[1]) > Math.hypot(to[0] - from[0], to[1] - from[1]) + 0.5 || s.y < y - 1.6, 8);
    check(`the plank at ${from} carries a walker across`, over.y > y - 1.6 && Math.hypot(over.x - to[0], over.z - to[1]) < 1.8, over);
  }
}

async function company(quarters) {
  for (const { name, gatherings } of quarters.filter((q) => q.gatherings.length > 0)) {
    await game.freshStalk();
    const [x, z] = gatherings[0].at;
    await at(x, 0, z);
    await game.waitGame(1.2);
    check(`${name}: standing in its first gathering hides the player`, await run(() => window.__khanjar.mission.blended));
  }
}

async function watchWalks() {
  const beats = async () => run(() => window.__khanjar.mission.watch.map((g) => [g.position.x, g.position.y, g.position.z]));
  const before = await beats();
  await game.waitGame(3);
  const after = await beats();
  const walked = after.map(([x, , z], i) => Math.hypot(x - before[i][0], z - before[i][2]));
  check('the watch of the quarters walks its beats', walked.length > 0 && walked.every((d) => d > 1), walked.map((d) => d.toFixed(1)).join(' '));
}

async function edgesOfTheWorld(edges, [x0, z0, x1, z1]) {
  for (const [where, from, toward] of edges) {
    await game.freshStalk();
    await at(from[0], 0.3, from[1], yawTo(from, toward));
    await game.waitGame(0.2);
    const end = await game.holdUntil(['ShiftLeft', 'Space', 'KeyW'], () => false, 6);
    const inside = end.x > x0 - 6 && end.x < x1 + 6 && end.z > z0 - 6 && end.z < z1 + 6 && end.y > -8;
    check(`the world ends ${where}, without a fall through it`, inside, end);
  }
}

let failed = 1;
try {
  await game.begin();
  await game.setInvulnerable(true);
  const city = await run(async () => {
    const [{ DISTRICTS }, { PLANKS }, { CITY }] = await Promise.all([import('/src/world/agra/districts.ts'), import('/src/world/agra/planks.ts'), import('/src/world/agra/sites.ts')]);
    return { quarters: DISTRICTS.map(({ id, name, paths, gatherings }) => ({ id, name, paths, gatherings })), planks: PLANKS, limits: CITY };
  });
  const quarters = city.quarters.filter((q) => part.quarters.includes(q.id));
  const owner = ([x, z]) => Object.keys(PARTS).find((p) => { const [x0, z0, x1, z1] = PARTS[p].ground; return x >= x0 && x < x1 && z >= z0 && z < z1; });
  if (only === 'lanes') await otherLanes(quarters);
  else {
    const strays = [...city.quarters.map((q) => q.id).filter((id) => id !== 'mosque' && !Object.values(PARTS).some((p) => p.quarters.includes(id))), ...city.planks.filter(([from]) => !owner(from))];
    check('every quarter and plank belongs to a part', strays.length === 0, strays);
    await firstLanes(quarters);
    await upTheWalls(part.climbs);
    await overThePlanks(city.planks.filter(([from]) => owner(from) === name));
    await company(quarters);
    if (part.watch) await watchWalks();
    await edgesOfTheWorld(part.edges, city.limits);
  }
  check('no page errors', game.errors.length === 0, game.errors.join('\n'));
  failed = 0;
} finally {
  failed += await game.finish();
}
process.exit(failed ? 1 : 0);
