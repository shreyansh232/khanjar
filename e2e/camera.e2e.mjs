// Camera e2e: he stands with a tree behind him, then fights driven by scripted "random" input in the places where the
// lens gets squeezed (the hall's marble plinth and columns, the barracks, the daftar, the tents), sampled every few
// frames. Fails when the player leaves the frame, is hidden behind something, or a surface right in front of the lens
// fills the view. A crown that thins out before the lens does not hide him; a trunk or a main bough does.
import { bootGame, SHOTS } from './harness.mjs';
import { join } from 'node:path';

/** Bad samples in a row that are still forgiven (a pole passing by); samples are ~50 ms apart. */
const FORGIVEN = 3;
const KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyF', 'KeyG', 'Space', 'KeyV', 'ShiftLeft'];

/** [name, x, y, z, yaw]: where the fight starts. */
const SITES = [
  ['hall plinth', -112, 0.88, 5.2, Math.PI], ['hall columns', -110, 0.88, 3, 0], ['barracks', -112, 0, -25, Math.PI],
  ['daftar', -154, 0, 13, -Math.PI / 2], ['tents', -97, 0, 19.5, Math.PI / 2], ['bazaar awnings', -2.4, 0, -24, 0],
];

/** [x, z, yaw]: standing here, a lens straight behind him would have a bough before it. */
const UNDER_TREES = [[-130.15, -40.85, 0.75 * Math.PI], [-153, 11, 0], [-140.5, 8, -Math.PI / 2], [-139.18, -4.82, -Math.PI / 4]];

const game = await bootGame();
const { page, run, check } = game;

/** Records, every third frame, what the lens sees. Runs in the page so no frame is missed. */
const startSampling = () => run(async () => {
  const { Raycaster, Vector3 } = await import('/node_modules/.vite/deps/three.js');
  const k = window.__khanjar;
  const world = k.player.character.root.parent.getObjectByName('world');
  const ray = new Raycaster();
  const dir = new Vector3();
  const first = () => ray.intersectObject(world, true).find((hit) => ![hit.object.material].flat().some((m) => m.userData.thinsOut));
  /** Is there a bough before the place the lens has in the open: 4.1 m behind him, over his right shoulder? */
  window.__boughBehind = (x, z, yaw) => {
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const chest = new Vector3(x, 1.25, z);
    dir.set(-4.1 * sin - 0.5 * cos, 1.35, -4.1 * cos + 0.5 * sin);
    ray.far = dir.length();
    ray.set(chest, dir.normalize());
    return ray.intersectObject(world, true).some((hit) => hit.object.name === 'boughs');
  };
  const onScreen = (v, cam) => { v.project(cam); return Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.98 && v.z < 1; };
  window.__cam = { bad: 0, worst: 0, samples: 0, first: null };
  let frame = 0;
  k.cameraOverride = (cam) => {
    if (++frame % 3) return;
    const s = window.__cam;
    s.samples++;
    cam.updateMatrixWorld(true);
    const p = k.player.position;
    ray.set(cam.position, cam.getWorldDirection(dir));
    ray.far = 0.8;
    const ahead = first()?.distance ?? Infinity;
    const chest = new Vector3(p.x, p.y + 1.25, p.z);
    ray.far = cam.position.distanceTo(chest) - 0.3;
    ray.set(cam.position, dir.subVectors(chest, cam.position).normalize());
    const hidden = ray.far > 0 && first() !== undefined;
    const framed = onScreen(new Vector3(p.x, p.y + 1.6, p.z), cam) && onScreen(new Vector3(p.x, p.y + 1.0, p.z), cam);
    const wrong = [ahead < 0.6 && `wall ${ahead.toFixed(2)}`, hidden && 'player hidden', !framed && 'player off screen'].filter(Boolean);
    s.bad = wrong.length ? s.bad + 1 : 0;
    if (s.bad > s.worst) {
      s.worst = s.bad;
      s.first = { wrong: wrong.join(', '), player: p.toArray().map((v) => +v.toFixed(2)), camera: cam.position.toArray().map((v) => +v.toFixed(2)), mode: k.player.mode };
    }
  };
});

/** Another run of input: `SEED=77 node e2e/camera.e2e.mjs`. */
let seed = Number(process.env.SEED ?? 5);
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** `seconds` of game time of arbitrary fighting around where the player stands, two guards on him. */
async function brawl(seconds) {
  const end = (await game.gameTime()) + seconds;
  const giveUp = Date.now() + seconds * 8000;
  while ((await game.gameTime()) < end) {
    if (Date.now() > giveUp) throw new Error(`the game stopped: ${game.errors.slice(0, 2).join(' | ')}`);
    const held = KEYS.filter(() => random() < 0.25);
    for (const key of held) await page.keyboard.down(key);
    await game.waitGame(0.08 + random() * 0.25);
    for (const key of held) await page.keyboard.up(key);
  }
}

try {
  await game.begin();
  await game.setInvulnerable(true, { blind: false });
  await startSampling();
  for (const [x, z, yaw] of UNDER_TREES) {
    const bough = await run(([x, z, yaw]) => {
      window.__khanjar.player.teleport(x, 0, z, yaw);
      return window.__boughBehind(x, z, yaw);
    }, [x, z, yaw]);
    await game.waitGame(0.5);
    await run(() => Object.assign(window.__cam, { bad: 0, worst: 0, first: null }));
    await game.waitGame(1);
    const seen = await run(() => window.__cam);
    await page.screenshot({ path: join(SHOTS, `camera-tree-${x}.png`) });
    check(`the tree behind him at ${x}, ${z} leaves him in view`, bough && seen.worst <= FORGIVEN, { bough, badInARow: seen.worst, ...seen.first });
  }
  for (const [name, x, y, z, yaw] of SITES) {
    await run(([x, y, z, yaw]) => {
      const { mission, player } = window.__khanjar;
      player.teleport(x, y, z, yaw);
      [0, 2].forEach((id, i) => {
        const guard = mission.guards[id];
        guard.position.set(x + (i ? 1.6 : -1.6), y, z + 1.2);
        guard.fighter.reset();
        guard.provoke({ x, z });
      });
      window.__cam.bad = window.__cam.worst = 0;
      window.__cam.first = null;
    }, [x, y, z, yaw]);
    await brawl(6);
    const seen = await run(() => window.__cam);
    await page.screenshot({ path: join(SHOTS, `camera-${name.replace(' ', '-')}.png`) });
    check(`a fight at the ${name} stays in view`, seen.worst <= FORGIVEN, { badInARow: seen.worst, ...seen.first });
  }
  check('no page errors', game.errors.length === 0, game.errors.slice(0, 3).join(' | '));
} catch (err) {
  check('suite ran to the end', false, String(err));
}
process.exit((await game.finish()) ? 1 : 0);
