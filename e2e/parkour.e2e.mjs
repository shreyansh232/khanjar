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
  // Timed in the page from the frame he sets off: on a busy machine the three key presses alone can take a second.
  await run(() => {
    window.__setOff = null;
    window.__onFrame = () => {
      if (Math.abs(window.__khanjar.player.position.x + 1.5) < 0.02) return;
      window.__setOff = window.__gameTime;
      window.__onFrame = undefined;
    };
  });
  const up = await game.holdUntil(['ShiftLeft', 'Space', 'KeyD'], (s) => s.onRoof, 7);
  const climbTime = up.t - (await run(() => window.__setOff));
  check('free-run scrambles up a 7 m wall', up.onRoof && Math.abs(up.y - 7) < 0.05, `${climbTime.toFixed(2)} s`);
  check('free-run climb is quick (< 4 s)', climbTime < 4, `${climbTime.toFixed(2)} s`);
  await game.shot('p1-freerun-roof.png');

  // Free-run across the roof: leaps the 2 m alley on its own and lands on the higher roof.
  await game.freshStalk();
  await game.teleport(-8, 7, -20);
  await game.waitGame(0.3);
  const across = await game.holdUntil(['ShiftLeft', 'Space', 'KeyD'], (s) => s.x < -17 && s.mode === 'ground', 4);
  check('free-run leaps the alley automatically', across.onRoof && Math.abs(across.y - 8) < 0.05, across);

  // Keys let go at a full run 1 m short of a roof's edge: he digs his heels in and stays up there, from any angle.
  await game.freshStalk();
  for (const deg of [0, 30, 60]) {
    await run((deg) => {
      const { player, collision } = window.__khanjar;
      const yaw = -Math.PI / 2 + (deg * Math.PI) / 180;
      const [x, z] = [Math.sin(yaw), Math.cos(yaw)];
      let edge = 0;
      while (collision.groundAt(-9 + x * edge, -20 + z * edge, 7) > 6.9) edge += 0.02;
      player.teleport(-9 + x * (edge - 1), 7, -20 + z * (edge - 1), yaw);
      player.body.velocity.set(x * 6.2, 0, z * 6.2);
    }, deg);
    await game.waitGame(0.8);
    const stood = await game.player();
    check(`let go 1 m from a roof edge at full run, ${deg} degrees off: stays on the roof`, stood.onRoof && Math.abs(stood.y - 7) < 0.05, stood);
  }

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

  // Hands on the ledge: hanging from the sunshade, each hand's knuckles lie on its top edge (within 4 cm).
  await game.freshStalk();
  await game.teleport(-3.0, 0, -18);
  await game.holdUntil(['KeyD', 'Space'], (s) => s.mode === 'climb', 3);
  await game.waitGame(1.2);
  const hands = await run(async () => {
    const { LEDGE_FACES } = await import('/src/world/ledges.ts');
    const face = LEDGE_FACES.find((f) => f.buildingId === 'b11' && f.normal.x === 1);
    const root = window.__khanjar.player.character.root;
    root.updateMatrixWorld(true);
    const row = face.rows[0];
    return ['l', 'r'].map((side) => {
      const p = root.getObjectByName(`middle_01_${side}`).getWorldPosition(root.position.clone());
      const out = (p.x - face.origin.x) * face.normal.x + (p.z - face.origin.z) * face.normal.z;
      return { above: p.y - row.y, onSlab: out < row.out + 0.02 && out > 0 };
    });
  });
  check('both hands lie on the sunshade edge (< 4 cm of the grip height)',
    hands.every((h) => Math.abs(h.above) < 0.04 && h.onSlab), hands);
  await game.run(() => window.__khanjar.player.teleport(-3.0, 0, -18, 0));

  // Every climbable facade leads to the roof; the balcony face and stall-fronted facade are climbable too.
  await game.setInvulnerable(true);
  const faces = await run(async () => {
    const { LEDGE_FACES } = await import('/src/world/ledges.ts');
    return LEDGE_FACES.map((f) => ({
      id: f.buildingId, n: f.normal, o: f.origin, a: f.along, w: f.width, balconyU: f.balconyU, top: f.top,
    }));
  });
  /** Stands `dist` m off the wall at `u`, facing it, and holds free-run up until on the roof (or `seconds` pass). */
  const climbFrom = async (f, u, seconds = 9, dist = 1.2) => {
    await game.freshStalk();
    await run(([f, u, dist]) => window.__khanjar.player.teleport(
      f.o.x + f.a.x * u + f.n.x * dist, 0, f.o.z + f.a.z * u + f.n.z * dist, Math.atan2(-f.n.x, -f.n.z)), [f, u, dist]);
    await game.waitGame(0.25);
    const s = await game.holdUntil(['ShiftLeft', 'Space', 'KeyW'], (p) => p.onRoof, seconds);
    return s.onRoof && Math.abs(s.y - f.top) < 0.05;
  };
  await run(() => { window.__khanjar.timeScale = 2; });
  const stuck = [];
  for (const f of faces) {
    const candidates = [f.balconyU ?? 0, f.w / 4, -f.w / 4];
    let ok = false;
    for (const u of candidates) if (!ok) ok = await climbFrom(f, u);
    if (!ok) stuck.push(`${f.id} (${f.n.x},${f.n.z})`);
  }
  check(`all ${faces.length} climbable facades reach the roof`, stuck.length === 0, stuck.join(', '));
  const balcony = faces.find((f) => f.balconyU !== null && f.top >= 7);
  check('the balcony bay is climbable to the roof', await climbFrom(balcony, balcony.balconyU, 12), balcony.id);
  await run(() => { window.__khanjar.timeScale = 1; });

  // The camera stays clear of the facade relief (balcony, panels) the whole way up the balcony bay, and
  // topping out with the key held walks on across the roof instead of standing still.
  await run((f) => {
    window.__camClear = Infinity;
    const { camera, player } = window.__khanjar;
    const sample = () => {
      const out = (camera.position.x - f.o.x) * f.n.x + (camera.position.z - f.o.z) * f.n.z;
      const over = (player.position.x - f.o.x) * f.n.x + (player.position.z - f.o.z) * f.n.z < 0;
      if (player.mode === 'climb' && !over) window.__camClear = Math.min(window.__camClear, out);
      requestAnimationFrame(sample);
    };
    sample();
  }, balcony);
  await climbFrom(balcony, balcony.balconyU, 12);
  const roofStart = await game.player();
  const clear = await run(() => window.__camClear);
  check('the camera stays in front of the balcony relief while climbing', clear >= 1.25, clear.toFixed(2));
  // Keep W held a moment after topping out: he should carry on walking, not stand at the parapet.
  const walkedOn = await game.holdUntil(['KeyW'], (p) => Math.hypot(p.x - roofStart.x, p.z - roofStart.z) > 0.5, 1.5);
  const moved = Math.hypot(walkedOn.x - roofStart.x, walkedOn.z - roofStart.z);
  check('topping out with the key held walks on across the roof', walkedOn.onRoof && moved > 0.5, { moved: moved.toFixed(2) });

  // A stall against a facade: scramble onto it, then leap for the sunshade and climb on to the roof.
  await game.freshStalk();
  await game.teleport(-1.6, 0, -24);
  await run(() => window.__khanjar.player.teleport(-2.3, 0, -24, -Math.PI / 2));
  await game.waitGame(0.3);
  await page.keyboard.down('KeyW');
  await page.keyboard.press('Space');
  const onStall = await game.until((s) => s.y > 2.2 && s.mode === 'ground', 3);
  await page.keyboard.press('Space');
  const stallRoof = await game.until((s) => s.onRoof, 10);
  await page.keyboard.up('KeyW');
  check('a stall can be scrambled onto', Math.abs(onStall.y - 2.3) < 0.05, onStall);
  check('from the stall the facade climbs to the roof', stallRoof.onRoof && Math.abs(stallRoof.y - 7) < 0.05, stallRoof);

  // Free-run down: Shift + C walking off a roof edge lowers over the parapet into a hang, then climbs down
  // to the street and drops clear (a plain C would only let go).
  await game.freshStalk();
  await run(() => window.__khanjar.player.teleport(-5.2, 7, -20, Math.PI / 2));
  await game.waitGame(0.4);
  const lowered = await game.holdUntil(['ShiftLeft', 'KeyW', 'KeyC'], (p) => p.mode === 'climb', 3);
  check('free-run down at the roof edge lowers into a hang', lowered.mode === 'climb' && lowered.y > 4, lowered);
  const down = await game.holdUntil(['ShiftLeft', 'KeyW', 'KeyC'], (p) => p.mode === 'ground' && p.y < 0.2, 8);
  check('free-run down climbs to the street quickly', down.mode === 'ground' && down.y < 0.2, down);

  // Free-run down at an edge with no ledges (a blank alley wall): steps off and lands on the ground below.
  await game.freshStalk();
  await run(() => window.__khanjar.player.teleport(-13.4, 7, -20, -Math.PI / 2));
  await game.waitGame(0.4);
  const hopped = await game.holdUntil(['ShiftLeft', 'KeyW', 'KeyC'], (p) => p.mode === 'air' && p.y < 6.5, 2);
  const landedDown = await game.until((p) => p.y < 0.2 && p.mode === 'ground', 4);
  check('free-run down off a blank wall hops down', hopped.mode === 'air' && landedDown.y < 0.2, { hopped, landedDown });

  // Hanging from the lintel course next to the balcony: a sideways jump leaps the gap to the far run.
  const toLintel = async (f, u) => {
    await game.freshStalk();
    await run(([f, u]) => window.__khanjar.player.teleport(
      f.o.x + f.a.x * u + f.n.x * 1.2, 0, f.o.z + f.a.z * u + f.n.z * 1.2, Math.atan2(-f.n.x, -f.n.z)), [f, u]);
    await game.waitGame(0.25);
    // Unhurried, and let go on the frame he gets there: a late key-up climbs on, or right over the top.
    await game.holdToFrame(['Space', 'KeyW'], (p) => p.mode === 'climb' && p.position.y > 3.2, 4);
    await game.waitGame(1.2); // the lead hand lets the pose settle and the camera swings round behind
    return game.player();
  };
  const sign = balcony.balconyU - 2.0 > -balcony.w / 2 + 0.6 ? 1 : -1;
  const startU = balcony.balconyU - sign * 2.0;
  const before = await toLintel(balcony, startU);
  await page.keyboard.down(sign > 0 ? 'KeyD' : 'KeyA');
  await page.keyboard.press('Space');
  const leapt = await game.until((p) => Math.hypot(p.x - before.x, p.z - before.z) > 2.2, 2);
  await page.keyboard.up(sign > 0 ? 'KeyD' : 'KeyA');
  await game.waitGame(0.8);
  const leaptEnd = await game.player();
  check('a sideways jump leaps the balcony gap on the lintel course',
    before.mode === 'climb' && leaptEnd.mode === 'climb' && Math.hypot(leapt.x - before.x, leapt.z - before.z) > 2.2, { before, leaptEnd });

  // Round the corner of a building: shimmying to the end of the lintel course wraps onto the next face.
  const corner = faces.find((f) => f.id === 'b13' && f.n.x === 1);
  if (corner) {
    const start = await toLintel(corner, corner.w / 2 - 1.2);
    const yawBefore = await run(() => window.__khanjar.player.yaw);
    await game.holdUntil(['KeyD'], (p) => Math.abs(p.z - start.z) > 3, 3);
    await game.waitGame(1);
    const yawAfter = await run(() => window.__khanjar.player.yaw);
    const turned = Math.abs(Math.atan2(Math.sin(yawAfter - yawBefore), Math.cos(yawAfter - yawBefore)));
    check('shimmying to a building corner wraps round onto the next wall', start.mode === 'climb' && turned > 1.4 && (await game.player()).mode === 'climb', { start, yawBefore, yawAfter });
  }

  // The camera in the fort's tight rooms and doorways: never inside a collider, never cut off from the head, and
  // the player well framed (head and hips on screen, model visible unless the lens is within half a metre, view
  // not staring at the floor).
  const spots = [[-160, -5, 1.57], [-155, 0, 0], [-140, -15, 1.57], [-154, 13, -1.57], [-150, -20, 0], [-130, -40, 1.57],
    [-154, 13, 1.57], [-155, -25, 0]];
  const tight = [];
  for (const [x, z, yaw] of spots) {
    await game.freshStalk();
    await run(([x, z, yaw]) => window.__khanjar.player.teleport(x, 0, z, yaw), [x, z, yaw]);
    await game.waitGame(1.5);
    const view = await run(() => {
      const { camera, player, collision } = window.__khanjar;
      const V = camera.position.constructor;
      const c = camera.position;
      const p = player.position;
      const head = new V(p.x, p.y + 1.7, p.z);
      const hips = new V(p.x, p.y + 0.9, p.z);
      camera.updateMatrixWorld(true);
      const onScreen = (v) => { const n = v.clone().project(camera); return Math.abs(n.x) < 0.95 && Math.abs(n.y) < 0.95 && n.z < 1; };
      const d = c.distanceTo(new V(p.x, p.y + 1.55, p.z));
      const steps = Math.max(1, Math.floor(d / 0.1));
      let cut = false;
      for (let i = 1; i < steps - 3; i++) {
        const t = i / steps;
        if (collision.colliders.some((b) => b.box.containsPoint({ x: c.x + (p.x - c.x) * t, y: c.y + (p.y + 1.55 - c.y) * t, z: c.z + (p.z - c.z) * t }))) cut = true;
      }
      const pitchDown = -Math.asin(camera.getWorldDirection(new V()).y);
      return {
        inside: collision.colliders.some((b) => b.box.containsPoint(c)), cut, d: +d.toFixed(2), pitchDown: +pitchDown.toFixed(2),
        framed: onScreen(head) && onScreen(hips), hidden: !player.character.root.visible,
      };
    });
    if (view.inside || view.cut || !view.framed || (view.hidden && view.d > 0.55) || view.pitchDown > 0.62 || view.pitchDown < -0.96) {
      tight.push({ x, z, yaw, ...view });
    }
  }
  check('the camera keeps the player framed and out of walls in tight fort rooms', tight.length === 0, tight);

  // Walking through the guardroom door to the cell door: the camera never hides the player behind the lintel,
  // and the lens is never right up against a wall.
  await game.freshStalk();
  await run(() => window.__khanjar.player.teleport(-82.5, 0, -4, Math.PI));
  await game.waitGame(0.8);
  const doorway = [];
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 14; i++) {
    await game.waitGame(0.25);
    doorway.push(await run(() => {
      const { camera, player, collision } = window.__khanjar;
      const V = camera.position.constructor;
      const p = player.position;
      camera.updateMatrixWorld(true);
      const onScreen = (v) => { const n = v.clone().project(camera); return Math.abs(n.x) < 0.95 && Math.abs(n.y) < 0.95 && n.z < 1; };
      const c = camera.position;
      const nearWall = collision.colliders.some((b) => c.x > b.box.min.x - 0.3 && c.x < b.box.max.x + 0.3
        && c.y > b.box.min.y - 0.3 && c.y < b.box.max.y + 0.3 && c.z > b.box.min.z - 0.3 && c.z < b.box.max.z + 0.3);
      return { z: +p.z.toFixed(1), framed: onScreen(new V(p.x, p.y + 1.7, p.z)) && onScreen(new V(p.x, p.y + 0.9, p.z)), visible: player.character.root.visible, nearWall };
    }));
  }
  await page.keyboard.up('KeyW');
  const doorBad = doorway.filter((d) => !d.framed || !d.visible || d.nearWall);
  check('through the guardroom door the player stays framed and the lens clear of walls', doorBad.length === 0, doorBad);

  // Re-seating the camera (a cutscene ended): straight behind the facing, clear of walls, player framed, at once.
  await game.freshStalk();
  await run(() => {
    const { player } = window.__khanjar;
    player.teleport(-148.6, 0, 11.9, 0);
    player.resetCamera();
  });
  const seat = await run(() => {
    const { camera, player, collision } = window.__khanjar;
    const V = camera.position.constructor;
    const p = player.position;
    camera.updateMatrixWorld(true);
    const n = new V(p.x, p.y + 1.7, p.z).project(camera);
    const behind = camera.getWorldDirection(new V());
    return {
      inside: collision.colliders.some((b) => b.box.containsPoint(camera.position)),
      framed: Math.abs(n.x) < 0.95 && Math.abs(n.y) < 0.95 && n.z < 1,
      faces: behind.z > 0, // looking along +Z, the way the player faces
    };
  });
  check('resetCamera puts the camera behind the player, clear of walls, with the player in frame', !seat.inside && seat.framed && seat.faces, seat);

  // A dodge toward a facade in a fight must not latch onto the wall (an escape exploit).
  await game.freshStalk();
  await run(() => {
    const p = window.__khanjar.player;
    p.teleport(-3.2, 0, -17.5, -Math.PI / 2);
    window.__plainUpdate = p.update;
    const update = p.update.bind(p);
    p.update = (dt) => { p.stance = { face: null }; update(dt); }; // combat would set this during a fight
  });
  await game.waitGame(0.3);
  await page.keyboard.down('KeyW');
  await page.keyboard.press('Space');
  let grabbedInFight = false;
  const fightEnd = (await game.gameTime()) + 1.5;
  while ((await game.gameTime()) < fightEnd) {
    if ((await game.player()).mode === 'climb') grabbedInFight = true;
    await page.waitForTimeout(30);
  }
  await page.keyboard.up('KeyW');
  await run(() => { window.__khanjar.player.update = window.__plainUpdate; window.__khanjar.player.stance = null; });
  check('a dodge toward a facade mid-fight does not grab it', !grabbedInFight);

  // Drop attack: from the roof edge above the street, E leaps down onto a guard.
  // Fresh restart: earlier sections alert guards, and an alarmed target runs for it.
  await game.setInvulnerable(false);
  await game.restart();
  const edge = await run(() => {
    const { player, mission } = window.__khanjar;
    // The mark is in the fort now: a street guard stands below the roof edge instead.
    const t = { x: -2, z: -8 };
    mission.guards[0].position.set(t.x, 0, t.z);
    mission.guards[0].faceToward({ x: 0, z: -8 }, 100);
    mission.guards[0].act = () => undefined; // stands still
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
  await game.waitGame(2.5);
  const landed = await run(() => !window.__khanjar.mission.guards[0].alive);
  await game.shot('p2-drop-attack.png');
  const after = await game.player();
  check('strike prompt shows above the guard', ready, edge);
  check('E from the roof leaps down and kills the guard', landed && after.y < 0.5, after);
  check('no page errors', game.errors.length === 0, game.errors.slice(0, 3).join(' | '));
} catch (err) {
  check('suite ran to the end', false, String(err));
} finally {
  failed = await game.finish();
}
process.exit(failed ? 1 : 0);
