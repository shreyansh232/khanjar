// End-to-end audio: the context unlocks on Begin, every asset decodes, and gameplay produces the
// right sounds (footsteps by gait and surface, grips, jump/land, kill). Headless can't be heard, so
// we assert on what the engine reports having played (window.__khanjar.audio).
import { bootGame } from './harness.mjs';

const game = await bootGame();
const { check, page, run } = game;
let failed = 1;

const audio = () => run(() => JSON.parse(JSON.stringify(window.__khanjar.audio)));
const counts = async () => (await audio()).playedCount;
const sum = (c, prefix) => Object.entries(c).filter(([k]) => k.startsWith(prefix)).reduce((n, [, v]) => n + v, 0);
const diff = (after, before) => Object.fromEntries(Object.entries(after).map(([k, v]) => [k, v - (before[k] ?? 0)]).filter(([, v]) => v));

/** What is played in the 3 s of game time after `keys` set him going, counted in the page: a look from here comes late. */
async function heardIn3s(keys) {
  await game.teleport(0, 0, -30);
  await game.waitGame(0.3);
  const heard = run(() => new Promise((done) => {
    const { player, audio } = window.__khanjar;
    const from = player.position.z;
    let before = null;
    let start = 0;
    window.__onFrame = () => {
      if (!before) {
        if (player.position.z - from < 0.2) return;
        before = { ...audio.playedCount };
        start = window.__gameTime;
      }
      if (window.__gameTime - start < 3) return;
      window.__onFrame = undefined;
      done([{ ...audio.playedCount }, before]);
    };
  }));
  for (const k of keys) await page.keyboard.down(k);
  const [after, before] = await heard;
  for (const k of [...keys].reverse()) await page.keyboard.up(k);
  return diff(after, before);
}

try {
  await game.begin();
  await page.waitForFunction(() => window.__khanjar.audio.contextState === 'running', null, { timeout: 5000 }).catch(() => {});
  let a = await audio();
  check('AudioContext is running after Begin', a.contextState === 'running', a.contextState);

  await page.waitForFunction(() => Object.keys(window.__khanjar.audio.durations).length >= 120 && !!window.__khanjar.audio.durations.combat, null, { timeout: 15_000 }).catch(() => {});
  a = await audio();
  const lengths = Object.values(a.durations);
  check('every asset decodes', a.failed.length === 0 && lengths.length >= 120, `${lengths.length} loaded, failed: ${a.failed}`);
  check('decoded durations are sane', lengths.every((d) => d > 0.05 && d < 40), `${Math.min(...lengths).toFixed(2)}..${Math.max(...lengths).toFixed(2)} s`);
  const streams = await run(() => Promise.all(['bazaar', ...['calm_1', 'calm_2', 'after', 'grief', 'struck', 'seal', 'done', 'fallen'].map((n) => `music/${n}`)].map((n) => new Promise((res) => {
    const el = new Audio(`/assets/audio/${n}.mp3`);
    el.addEventListener('loadedmetadata', () => res(el.duration));
    el.addEventListener('error', () => res(0));
  }))));
  check('the streamed bed and every phrase of the score load', streams.every((d) => d > 8), streams);
  const loops = [a.durations.hunt, a.durations.combat];
  check('the hunt and the fight are cut to the same eight bars', loops.every((d) => Math.abs(d - 19.2) < 0.08), loops);

  // Footstep cadence: walk vs run over 3 s of game time.
  await game.setInvulnerable(true);
  await game.freshStalk();
  /** Arman's own feet: a patrol walking by in mail is somebody else's. */
  const ownSteps = (delta) => sum(delta, 'step_') - (delta.step_guard ?? 0);
  const walkSteps = ownSteps(await heardIn3s(['KeyW']));
  const runDelta = await heardIn3s(['ShiftLeft', 'KeyW']);
  const runSteps = ownSteps(runDelta);
  check('walking makes ~4 steps/s', walkSteps >= 6 && walkSteps <= 16, `${walkSteps} in 3 s`);
  check('running is faster than walking', runSteps >= 8 && runSteps <= 22, `${runSteps} in 3 s`);
  check('running adds cloth rustle', (runDelta.cloth ?? 0) > 0, runDelta);
  check('the bazaar street is packed earth underfoot', (runDelta.step_dirt ?? 0) > 0 && !runDelta.step_stone, runDelta);

  // Roof, then plank: building b11 roof (y 7) leads onto the plank at x = -4.
  await game.freshStalk();
  await game.teleport(-12, 7, -20);
  await game.waitGame(0.3);
  let before = await counts();
  await game.holdUntil(['ShiftLeft', 'KeyA'], (s) => s.x > -3, 4);
  const surfaces = diff(await counts(), before);
  check('roofs have their own duller step', (surfaces.step_roof ?? 0) > 0, surfaces);
  check('plank footsteps use the wood bank', (surfaces.step_wood ?? 0) > 0, surfaces);

  // Climbing: catch the ledge and keep climbing.
  await game.freshStalk();
  await game.teleport(-2.6, 0, -17);
  await game.waitGame(0.3);
  before = await counts();
  await page.keyboard.down('KeyD');
  await game.until((s) => s.x < -2.8, 2);
  await page.keyboard.down('Space');
  await game.until((s) => s.mode === 'climb', 2);
  await game.until((s) => s.onRoof, 6);
  await page.keyboard.up('Space'); await page.keyboard.up('KeyD');
  const climb = diff(await counts(), before);
  check('climbing makes grip sounds', (climb.grip ?? 0) >= 2, climb);
  check('climbing makes effort sounds', (climb.effort ?? 0) + (climb.scrape ?? 0) > 0, climb);

  // Ambience: roof height shifts the mix from crowd to wind and pigeons.
  await game.waitGame(1.5);
  const roofLevels = (await audio()).levels;
  await game.teleport(0, 0, -30);
  await game.waitGame(0.5);
  const streetLevels = (await audio()).levels;
  check('crowd is louder on the street than the roof', streetLevels.crowd > roofLevels.crowd * 2, { street: streetLevels.crowd, roof: roofLevels.crowd });
  check('the evening is louder on the roof: wind, and birds going over', roofLevels.wind > streetLevels.wind * 2 && roofLevels.dusk > streetLevels.dusk, { roof: roofLevels, street: streetLevels });
  check('no fight music outside a fight', !streetLevels.combat, streetLevels);

  // Every space has its own echo, the fort its own sounds, and the counting-room goes quiet.
  const heardAt = async (x, y, z) => {
    await game.teleport(x, y, z);
    await page.waitForTimeout(700);
    return audio();
  };
  const street = await heardAt(0, 0, -30);
  const ward = await heardAt(-100, 0, 4);
  const desk = await heardAt(-156, 0, 19);
  check('street, ward and counting-room each sound like themselves', new Set([street.space, ward.space, desk.space]).size === 3, [street.space, ward.space, desk.space]);
  check('the bazaar fades and the garrison rises inside the fort', ward.levels.garrison > 0.1 && ward.levels.crowd < street.levels.crowd * 0.2, { street: street.levels, ward: ward.levels });
  check('the counting-room is hushed', desk.levels.garrison < ward.levels.garrison * 0.3 && desk.mood === 'silence', { ward: ward.levels, desk: desk.levels, mood: desk.mood });
  const court = await heardAt(-143.5, 0, 5);
  check('the fountain is heard in the palace court and not from the bazaar', court.levels.fountain > 0.1 && street.levels.fountain < 0.05, { court: court.levels.fountain, street: street.levels.fountain });

  // Jump and land.
  await game.freshStalk();
  await game.teleport(0, 0, -30);
  await game.waitGame(0.3);
  before = await counts();
  await page.keyboard.press('Space');
  await game.waitGame(1);
  const jump = diff(await counts(), before);
  check('jump makes effort and cloth sounds', (jump.effort ?? 0) > 0 && (jump.cloth ?? 0) > 0, jump);
  check('landing makes a thud', sum(jump, 'land_') > 0, jump);

  // Kill: stand behind the target and strike. The kill event comes from the combat system, so a
  // game that doesn't emit it yet is reported as skipped rather than failed.
  await game.setInvulnerable(false);
  await game.freshStalk();
  await run(async () => {
    const { events } = await import('/src/core/events.ts');
    window.__kills = 0;
    events.on('kill', () => { window.__kills++; });
  });
  before = await counts();
  await game.teleport(0, 0, -32);
  await run(() => {
    const g = window.__khanjar.mission.guards[0];
    g.position.set(0, 0, -31);
    g.faceToward({ x: 0, z: 0 }, 100);
  });
  await game.waitGame(0.1);
  await page.keyboard.press('KeyE');
  await game.waitGame(1.5);
  const kill = diff(await counts(), before);
  if (await run(() => window.__kills)) check('a kill is weight, blade and cloth, then the body and his gear going down', ['hit_body', 'hit_cut', 'hit_cloth', 'body_fall', 'gear_fall'].every((b) => (kill[b] ?? 0) > 0), kill);
  else console.log('SKIP a stab kill emits no kill event yet', kill);

  // Combat and crowd events, emitted directly on the bus: each must map to a sound.
  const emitted = await run(async () => {
    const { events } = await import('/src/core/events.ts');
    const at = { x: 0, y: 0, z: -28 };
    const sent = [
      ['swing', { at, weapon: 'khanjar' }], ['swing', { at, weapon: 'sword' }],
      ['hit', { at, weapon: 'khanjar', lethal: false, victim: 'guard' }],
      ['hit', { at, weapon: 'sword', lethal: false, victim: 'player' }],
      ['kill', { at, victim: 'guard', stealth: true }],
      ['block', { at }], ['counter', { at }], ['parry', { at }], ['playerHurt', {}],
      ['weaponSwitch', { weapon: 'sword' }], ['weaponSwitch', { weapon: 'khanjar' }],
      ['shout', { at }], ['alert', { at }], ['civilianScream', { at }],
      ['missionState', { state: 'complete' }],
    ];
    for (const [name, payload] of sent) events.emit(name, payload);
    return sent.length;
  });
  await page.waitForTimeout(300);
  const synthetic = diff(await counts(), before);
  const expected = ['swing_light', 'swing_blade', 'hit_cut', 'hit_body', 'body_fall', 'clash', 'parry', 'hurt',
    'knife_draw', 'sword_draw', 'shout', 'startle', 'guard_hurt'];
  const missing = expected.filter((b) => !synthetic[b]);
  check('finishing the contract has its phrase', (await audio()).phrase === 'done', (await audio()).phrase);
  check(`${emitted} synthetic combat events all sound`, missing.length === 0, { missing });

  // A fight in a busy street: the crowd cries out once, not at every blow; the men who are struck are the ones heard.
  await game.setInvulnerable(true, { blind: false });
  await game.restart();
  await run(async () => {
    const { events } = await import('/src/core/events.ts');
    window.__hits = 0;
    events.on('hit', ({ victim, lethal }) => { if (victim === 'guard' && !lethal) window.__hits++; });
  });
  await game.teleport(0, 0, -20);
  before = await counts();
  await run(() => {
    [0, 1, 2].forEach((i) => {
      const g = window.__khanjar.mission.guards[i];
      g.position.set((i - 1) * 2, 0, -16);
      g.fighter.rand = () => 0.99; // never blocks or sidesteps, so blows land whatever the dice say
      g.provoke({ x: 0, z: -20 });
    });
  });
  for (let i = 0; i < 24; i++) {
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(400);
  }
  const brawl = diff(await counts(), before);
  const hits = await run(() => window.__hits);
  check('a ten-second street fight startles the crowd at most once', (brawl.startle ?? 0) <= 1 && !brawl.scream, brawl);
  check('guards who are struck cry out themselves', hits > 0 && (brawl.guard_hurt ?? 0) + (brawl.guard_pain ?? 0) > 0, { hits, brawl });
  await game.setInvulnerable(false);

  // A dodge whooshes and a guard's wind-up gives a cue.
  before = await counts();
  await run(async () => (await import('/src/core/events.ts')).events.emit('dodge', { at: { x: 0, y: 0, z: -28 }, by: 'player' }));
  await page.waitForTimeout(150);
  const dodgeSound = diff(await counts(), before);
  check('a dodge plays a whoosh and cloth', (dodgeSound.swing_heavy ?? 0) > 0 && (dodgeSound.cloth ?? 0) > 0, dodgeSound);
  before = await counts();
  await run(async () => (await import('/src/core/events.ts')).events.emit('windup', { at: { x: 0, y: 0, z: -28 }, archetype: 'regular', seconds: 0.75 }));
  await page.waitForTimeout(150);
  check('a wind-up plays a cue', (diff(await counts(), before).sword_draw ?? 0) > 0, diff(await counts(), before));

  // Suspicion has a sound of its own that rises with the highest meter, and a guard who wonders says so.
  await game.setInvulnerable(true, { blind: false });
  await game.restart();
  await game.teleport(-50, 0, -40); // nobody about to be taken for
  await page.waitForTimeout(400);
  before = await counts();
  const calm = (await audio()).levels.drone;
  await run(() => {
    const g = window.__khanjar.mission.guards[0];
    g.position.set(-50, 0, -37.6); // the street watch minds a man who only stands within 3 m
    g.faceToward({ x: -50, z: -40 }, 100);
    g.__act = g.act;
    g.act = () => undefined; // he stands and looks
  });
  const noticed = await page.waitForFunction(() => window.__khanjar.audio.levels.drone > 0.02, null, { timeout: 8000 }).then(() => true, () => false);
  const wondered = await page.waitForFunction((n) => (window.__khanjar.audio.playedCount.guard_huh ?? 0) > n, before.guard_huh ?? 0, { timeout: 4000 }).then(() => true, () => false);
  check('suspicion is heard: a drone that is silent at rest, and a guard who wonders aloud', calm === 0 && noticed && wondered, { calm, noticed, wondered });
  await run(() => { const g = window.__khanjar.mission.guards[0]; g.act = g.__act; });
  await game.setInvulnerable(false);

  // Pausing quiets the world, and it comes back.
  const loudness = () => run(async () => {
    const output = window.__khanjar.audio.taps.mix;
    const probe = output.context.createAnalyser();
    output.connect(probe);
    const samples = new Float32Array(probe.fftSize);
    let energy = 0;
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 40));
      probe.getFloatTimeDomainData(samples);
      energy += samples.reduce((e, x) => e + x * x, 0) / samples.length;
    }
    output.disconnect(probe);
    return Math.sqrt(energy / 20);
  });
  const pause = async (paused) => {
    await run(async (p) => (await import('/src/core/events.ts')).events.emit('pause', { paused: p }), paused);
    await page.waitForTimeout(700);
  };
  await game.restart();
  await game.teleport(0, 0, -30);
  await page.waitForTimeout(2500);
  const playing = await loudness();
  await pause(true);
  const paused = await loudness();
  await pause(false);
  const back = await loudness();
  // Back is held against the paused world: what was playing before may have been one loud cry or gong.
  check('pausing quiets the world and resuming brings it back', playing > 0.003 && paused < playing * 0.4 && back > 0.003 && back > paused * 2, { playing, paused, back });

  // The fight music comes in only during open combat.
  const drumLevel = () => audio().then((a) => a.levels.combat ?? 0);
  await run(async () => (await import('/src/core/events.ts')).events.emit('combatStart', {}));
  await page.waitForTimeout(200);
  const during = await drumLevel();
  await run(async () => (await import('/src/core/events.ts')).events.emit('combatEnd', {}));
  await page.waitForTimeout(200);
  check('the fight has its music, and only the fight', during > 0 && (await drumLevel()) === 0, { during });

  // Restarting mid-fight silences the fight music (the director ends the fight it was in).
  await game.restart();
  await game.teleport(0, 0, -32);
  await run(() => {
    const g = window.__khanjar.mission.guards[0];
    g.position.set(0, 0, -29.8);
    g.provoke({ x: 0, z: -32 });
  });
  await page.waitForFunction(() => window.__khanjar.mission.combat.inFight, null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const fighting = await drumLevel();
  await game.holdRestart();
  await game.waitState('stalk', 5000);
  await page.waitForTimeout(300);
  check('restart mid-fight turns the fight music off', fighting > 0 && (await drumLevel()) === 0, { fighting });

  check('no page errors', game.errors.length === 0, game.errors);
  console.log('recent files:', (await audio()).recent.join(' '));
  failed = 0;
} finally {
  failed = (await game.finish()) || failed;
}
process.exit(failed ? 1 : 0);
