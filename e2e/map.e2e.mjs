// The city beyond the bazaar, played: every quarter is walked along its own lane, climbed by the handholds the player
// sees, crossed by its planks, found full of people and guards, and closed at the edges of the world.
// `node e2e/map.e2e.mjs [foot] [walls] [planks] [people] [edges]`: the parts named, or all of them. `lanes` runs every
// other lane of every quarter too; it takes minutes, so it only runs when named.
import { bootGame } from './harness.mjs';

const game = await bootGame();
const { check, page, run } = game;
const KEEP_RIGHT_OF_WAY = 1.4;
const yawTo = (from, to) => Math.atan2(to[0] - from[0], to[1] - from[1]);
const at = (x, y, z, yaw = 0) => run(([x, y, z, yaw]) => window.__khanjar.player.teleport(x, y, z, yaw), [x, y, z, yaw]);
/** Turns the player and the camera behind him without moving either. */
const face = (yaw) => run((yaw) => { const p = window.__khanjar.player; p.teleport(p.position.x, p.position.y, p.position.z, yaw); }, yaw);

/** Runs from point to point as a player would, turning at each; returns where the first unreached point was. */
async function follow(points) {
  await at(points[0][0], 0, points[0][1], yawTo(points[0], points[1]));
  await game.waitGame(0.2);
  for (const to of points.slice(1)) {
    const s = await game.player();
    await face(yawTo([s.x, s.z], to));
    const away = (p) => Math.hypot(p.x - to[0], p.z - to[1]);
    const end = await game.holdUntil(['ShiftLeft', 'KeyW'], (p) => away(p) < KEEP_RIGHT_OF_WAY, away(s) / 2.5 + 3);
    if (away(end) >= KEEP_RIGHT_OF_WAY) return { stoppedAt: [end.x, end.y, end.z].map((v) => +v.toFixed(1)), going: to };
  }
  return null;
}

async function onFoot({ districts }) {
  for (const { id, name, paths } of districts.filter((d) => d.paths.length > 0)) {
    await game.freshStalk();
    const stuck = await follow(paths[0]);
    check(`${name}: its first lane can be run from end to end`, stuck === null, stuck ?? '');
    await game.shot(`map-${id}.png`);
  }
}

async function everyLane({ districts }) {
  for (const { name, paths } of districts) {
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

async function upTheWalls() {
  const climbs = await run(async () => {
    const { LEDGE_FACES } = await import('/src/world/ledges.ts');
    const ids = ['mh-smith', 'tripolia-0', 'mansion-gate-0', 'my-house', 'sarai-gate-0', 'garden-gate-1', 'gd-s2', 'mn-south'];
    return ids.map((id) => {
      const f = LEDGE_FACES.filter((l) => l.buildingId === id).sort((a, b) => b.width - a.width)[0];
      return f ? { id, x: f.origin.x, z: f.origin.z, nx: f.normal.x, nz: f.normal.z, ax: f.along.x, az: f.along.z, width: f.width } : { id };
    });
  });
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

async function overThePlanks({ planks }) {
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

async function peopleAndWatch({ districts }) {
  for (const { name, gatherings } of districts.filter((d) => d.gatherings.length > 0)) {
    await game.freshStalk();
    const [x, z] = gatherings[0].at;
    await at(x, 0, z);
    await game.waitGame(1.2);
    check(`${name}: standing in its first gathering hides the player`, await run(() => window.__khanjar.mission.blended));
  }
  const beats = async () => run(() => window.__khanjar.mission.watch.map((g) => [g.position.x, g.position.y, g.position.z]));
  const before = await beats();
  await game.waitGame(3);
  const after = await beats();
  const walked = after.map(([x, , z], i) => Math.hypot(x - before[i][0], z - before[i][2]));
  check('the watch of the quarters walks its beats', walked.every((d) => d > 1), walked.map((d) => d.toFixed(1)).join(' '));
}

async function edgesOfTheWorld() {
  const edges = [['west, past the toll bar', [94, -42], [120, -42]], ['west, over the thorns', [96, -90], [130, -90]], ['west, by the garden wall', [97, 88], [130, 88]], ['north, along the city road', [-58, 128], [-58, 160]], ['north, over a garden wall', [16, 131], [16, 160]], ['south, over the fields', [90, -116], [90, -150]], ['south, by the ravines', [-90, -124], [-90, -150]], ['south, behind the mohalla', [-17, -117.8], [-17, -150]], ['east, into the river', [-158, 113], [-230, 113]]];
  for (const [name, from, toward] of edges) {
    await game.freshStalk();
    await at(from[0], 0.3, from[1], yawTo(from, toward));
    await game.waitGame(0.2);
    const end = await game.holdUntil(['ShiftLeft', 'Space', 'KeyW'], () => false, 9);
    const { CITY } = await run(async () => ({ CITY: (await import('/src/world/agra/sites.ts')).CITY }));
    const inside = end.x > CITY[0] - 6 && end.x < CITY[2] + 6 && end.z > CITY[1] - 6 && end.z < CITY[3] + 6 && end.y > -8;
    check(`the world ends ${name}, without a fall through it`, inside, end);
  }
}

const PARTS = { foot: onFoot, lanes: everyLane, walls: upTheWalls, planks: overThePlanks, people: peopleAndWatch, edges: edgesOfTheWorld };
const asked = process.argv.slice(2);

let failed = 1;
try {
  await game.begin();
  await game.setInvulnerable(true);
  const city = await run(async () => {
    const { DISTRICTS } = await import('/src/world/agra/districts.ts');
    const { PLANKS } = await import('/src/world/agra/planks.ts');
    return { districts: DISTRICTS.map(({ id, name, paths, gatherings, rounds }) => ({ id, name, paths, gatherings, rounds })), planks: PLANKS };
  });
  for (const [name, part] of Object.entries(PARTS)) if (asked.length ? asked.includes(name) : name !== 'lanes') await part(city);
  check('no page errors', game.errors.length === 0, game.errors.join('\n'));
  failed = 0;
} finally {
  failed += await game.finish();
}
process.exit(failed ? 1 : 0);
