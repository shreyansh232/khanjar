// End-to-end parkour: free-run up walls, ledge grabs, vaults, roof-edge leaps and the drop attack.
// Camera yaw starts at 0, so W = +Z, S = -Z, D = -X, A = +X.
import { bootGame } from './harness.mjs';

const game = await bootGame();
const { check, page, run } = game;
let failed = 1;

/** Building b11 spans x [-14, -4], z [-26, -14], roof 7 m; b01 is across the alley at x <= -16, roof 8 m. */
try {
  await game.begin();
  await game.setInvulnerable(true);

  // Free-run (Shift + Space held) straight into a wall: scrambles up and mantles without stopping.
  await game.freshStalk();
  await game.teleport(-1.5, 0, -17);
  await game.waitGame(0.3);
  const t0 = await game.gameTime();
  const up = await game.holdUntil(['ShiftLeft', 'Space', 'KeyD'], (s) => s.onRoof, 5);
  const climbTime = (await game.gameTime()) - t0;
  check('free-run scrambles up a 7 m wall', up.onRoof && Math.abs(up.y - 7) < 0.05, `${climbTime.toFixed(2)} s`);
  check('free-run climb is quick (< 4 s)', climbTime < 4, `${climbTime.toFixed(2)} s`);
  await game.shot('p1-freerun-roof.png');

  // Free-run across the roof: leaps the 2 m alley on its own and lands on the higher roof.
  await game.freshStalk();
  await game.teleport(-8, 7, -20);
  await game.waitGame(0.3);
  const across = await game.holdUntil(['ShiftLeft', 'Space', 'KeyD'], (s) => s.x < -17 && s.mode === 'ground', 4);
  check('free-run leaps the alley automatically', across.onRoof && Math.abs(across.y - 8) < 0.05, across);

  // Ledge grab: a jump into the wall catches it with no extra button, then pushing in climbs.
  await game.freshStalk();
  await game.teleport(-2.2, 0, -17);
  await game.waitGame(0.3);
  await page.keyboard.down('KeyD');
  await game.until((s) => s.x < -2.8, 2);
  await page.keyboard.press('Space');
  const caught = await game.until((s) => s.mode === 'climb', 2);
  check('jumping into a wall grabs it', caught.mode === 'climb', caught);
  const topped = await game.until((s) => s.onRoof, 5);
  await page.keyboard.up('KeyD');
  check('pushing into the wall climbs to the roof', topped.onRoof, topped);

  // A plain alley wall (no sunshade, no bands) cannot be climbed: b11's west face at x = -14.
  await game.freshStalk();
  await game.teleport(-15, 0, -20);
  await game.waitGame(0.2);
  let grabbedBlank = false;
  await page.keyboard.down('KeyA'); await page.keyboard.down('Space');
  const blankEnd = (await game.gameTime()) + 1.5;
  while ((await game.gameTime()) < blankEnd) {
    if ((await game.player()).mode === 'climb') grabbedBlank = true;
    await page.waitForTimeout(30);
  }
  await page.keyboard.up('Space'); await page.keyboard.up('KeyA');
  check('a wall without handholds cannot be climbed', !grabbedBlank);

  // Pulling away from the wall lets go.
  await game.freshStalk();
  await game.teleport(-3.2, 0, -17);
  await game.holdUntil(['KeyD', 'Space'], (s) => s.mode === 'climb' && s.y > 1.5, 3);
  await game.waitGame(1); // the camera settles behind the climber, so S points away from the wall
  const hanging = await game.player();
  const dropped = await game.holdUntil(['KeyS'], (s) => s.mode !== 'climb', 4);
  const nearWall = Math.abs(dropped.x - hanging.x) < 2.5 && Math.abs(dropped.z - hanging.z) < 1.5;
  check('pulling away lets go of the wall', hanging.mode === 'climb' && dropped.mode !== 'climb' && nearWall, { hanging, dropped });

  // Vault: running at a low prop (cart or pile of goods) hops over it.
  const lane = await run(() => {
    const { collision } = window.__khanjar;
    const free = (x, z) => collision.groundAt(x, z, 0.1) === 0
      && !collision.colliders.some((c) => x > c.box.min.x - 0.4 && x < c.box.max.x + 0.4 && z > c.box.min.z - 0.4 && z < c.box.max.z + 0.4);
    for (const c of collision.colliders) {
      if (c.climbable || c.box.max.y > 1.3 || c.box.max.y < 0.5) continue;
      const x = (c.box.min.x + c.box.max.x) / 2;
      const start = c.box.min.z - 2.5;
      const beyond = c.box.max.z + 1.2;
      if (free(x, start) && free(x, beyond) && free(x, start + 1.5)) return { x, start, far: c.box.max.z, tag: c.tag };
    }
    return null;
  });
  check('found a low prop to vault', lane !== null, lane ?? '');
  if (lane) {
    await game.freshStalk();
  await game.teleport(lane.x, 0, lane.start);
    await game.waitGame(0.3);
    let vaulted = false;
    await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW');
    const end = (await game.gameTime()) + 2;
    while ((await game.gameTime()) < end) {
      const s = await game.player();
      if (s.mode === 'action') vaulted = true;
      if (s.z > lane.far + 0.3) break;
      await page.waitForTimeout(15);
    }
    await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
    const after = await game.player();
    check(`running vaults the ${lane.tag}`, vaulted && after.z > lane.far, after);
  }

  // Drop attack: from the roof edge above the street, E leaps down onto the target.
  // Fresh restart: earlier sections alert guards, and an alarmed target runs for it.
  await game.setInvulnerable(false);
  await page.keyboard.press('KeyR');
  await game.waitState('stalk');
  const edge = await run(() => {
    const { player, mission } = window.__khanjar;
    const t = mission.target.position;
    const rows = [[-40, -28], [-26, -14], [-12, -3], [3, 12], [14, 26], [28, 40]];
    const row = rows.reduce((best, r) => (Math.abs((r[0] + r[1]) / 2 - t.z) < Math.abs((best[0] + best[1]) / 2 - t.z) ? r : best));
    const z = Math.min(row[1] - 0.5, Math.max(row[0] + 0.5, t.z));
    const x = t.x < 0 ? -4.4 : 4.4;
    player.teleport(x, 9, z);
    return { x, z, target: { x: t.x, z: t.z } };
  });
  await game.waitGame(0.8); // land on the roof first
  const ready = await page.waitForSelector('.kh-prompt:not(.kh-hidden)', { timeout: 2000 }).then(() => true, () => false);
  await page.keyboard.press('KeyE');
  const landed = await game.waitState('escape', 6000);
  await game.shot('p2-drop-attack.png');
  const after = await game.player();
  check('strike prompt shows above the target', ready, edge);
  check('E from the roof leaps down and kills the target', landed && after.y < 0.5, after);
  check('no page errors', game.errors.length === 0, game.errors.slice(0, 3).join(' | '));
} catch (err) {
  check('suite ran to the end', false, String(err));
} finally {
  failed = await game.finish();
}
process.exit(failed ? 1 : 0);
