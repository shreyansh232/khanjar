// Steps nine and ten, played: the man at Mukund's desk under Arman's blade, let go or struck down, then the ways to
// the real one in the dark hall: through the roof, face to face, or called to his desk by the letter.
// Run: node e2e/double.e2e.mjs [hold] [strike] [hall] [letter]   (all four by default).
import { bootGame } from './harness.mjs';
import { qilaPlay } from './tools/qilaPlay.mjs';

const PARTS = process.argv.length > 2 ? process.argv.slice(2) : ['hold', 'strike', 'hall', 'letter'];
const TAKE = /A blade to his throat/;
const HALL_OBJECTIVE = /the hall with no lamps/;

/** What the four parts share: a fresh contract with the pass in hand, and what there is to see of the two men. */
async function atTheDesk(t) {
  const { game, listen, wait, now } = t;
  const { run } = game;
  const table = (module, name) => game.table(module, name);
  async function fresh() {
    await game.restart();
    await game.givePass();
    await game.waitGame(0.5);
    await listen();
  }
  /** `turn` radians round from the way Nathu faces, `away` m from him, looking at him. */
  const beside = (turn, away = 1.1) => run(([turn, away]) => {
    const { player, mission } = window.__khanjar;
    const man = mission.double.nathu;
    const yaw = man.character.root.rotation.y + turn;
    const { x, y, z } = man.position;
    player.teleport(x + Math.sin(yaw) * away, y, z + Math.cos(yaw) * away, yaw + Math.PI);
  }, [turn, away]);
  const offered = async (label) => label.test((await now()).action ?? '');
  async function take() {
    await t.eFromBehind('nathu');
    return wait((s) => s.holding, 1);
  }
  const men = () => run(() => {
    const { mission } = window.__khanjar;
    const { nathu } = mission.double;
    return {
      nathu: [nathu.position.x, nathu.position.z], nathuAlive: nathu.alive, mukundAlive: mission.target.alive,
      mukund: [mission.target.position.x, mission.target.position.z], deeds: [...mission.deeds],
    };
  });
  const struckLines = (await table('/src/game/holdTalk.ts', 'STRUCK_TALK')).map((line) => line.text);
  return { ...t, fresh, beside, offered, take, men, table, struckLines };
}

async function hold(t) {
  const { game, fresh, beside, offered, take, men, table, inOrder, heard, now, wait, speed, dieAndGoOn } = t;
  const { check, page } = game;
  const talk = await table('/src/game/holdTalk.ts', 'HOLD_TALK');
  const moments = await table('/src/game/holdTalk.ts', 'MOMENTS');
  const daftar = await table('/src/world/fortPalaceRooms.ts', 'DAFTAR');

  const seen = [];
  for (const [side, turn] of [['front', 0], ['side', Math.PI / 2], ['behind', Math.PI]]) {
    await fresh(); // he turns to whoever stood before him a moment ago
    await beside(turn);
    await game.waitGame(0.1);
    seen.push([side, await offered(TAKE)]);
  }
  check('the blade is offered from behind and from the side, not to his face', String(seen.map(([, on]) => on)) === 'false,true,true', seen);

  await fresh();
  const held = await take();
  check('E takes him', held.holding, held);
  // He is still stepping in against the man's back for the first moment of it.
  await game.waitGame(0.5);
  const from = await now();
  for (const key of ['KeyQ', 'KeyG', 'KeyF', 'KeyT', 'Space']) {
    await page.keyboard.press(key);
    await game.waitGame(0.2);
  }
  const still = await now();
  check('with both arms full no other key does anything', still.holding && Math.hypot(still.x - from.x, still.z - from.z) < 0.2, { from, still });
  await page.keyboard.press('KeyE');
  const freed = await wait((s) => !s.holding, moments.letsGo + 5);
  await game.waitGame(1);
  check('the nine lines are heard in order, E only going on to the next', await inOrder(talk.map((line) => line.text)), await heard());
  check('and he is let go alive', !freed.holding && freed.deskDone && !freed.nathuDead && (await men()).nathuAlive, freed);
  check('the thing to do is the dark hall', HALL_OBJECTIVE.test((await now()).objective ?? ''), (await now()).objective);
  await speed(3);
  await game.waitGame(20);
  await speed(1);
  const [x, z] = (await men()).nathu;
  check('he gets down behind the desk', Math.hypot(x - daftar.hides[0], z - daftar.hides[1]) < 1.2, { nathu: [x, z], hides: daftar.hides });

  const kept = await wait((s) => /desk/.test(s.checkpoint ?? ''), 6);
  await dieAndGoOn();
  const back = await now();
  check('after a fall he goes on from there, Nathu as he was left', back.deskDone && !back.nathuDead && (await men()).nathuAlive, { kept, back });
}

async function strike(t) {
  const { game, fresh, beside, offered, take, men, table, inOrder, heard, now, wait, click, struckLines } = t;
  const { check, run } = game;
  const talk = await table('/src/game/holdTalk.ts', 'HOLD_TALK');
  const fallen = async () => {
    const s = await wait((s) => s.nathuDead, 2);
    const toast = (await wait((s) => s.toast !== null, 2)).toast;
    // The munshi's lines take as long as they are to read.
    const end = (await game.gameTime()) + 20;
    while (!(await inOrder(struckLines)) && (await game.gameTime()) < end) await game.page.waitForTimeout(100);
    return { dead: s.nathuDead && !(await men()).nathuAlive, toast, told: await inOrder(struckLines), lines: await heard() };
  };

  await fresh();
  await take();
  await game.waitGame(1.2);
  await click();
  const cut = await fallen();
  check('a click while he is held strikes him down', cut.dead, cut);
  check('the munshi says where the other is, and the palace has heard', cut.told && /palace has heard/.test(cut.toast ?? ''), cut);

  await fresh();
  await beside(Math.PI);
  await game.waitGame(0.1);
  await click();
  const struck = await fallen();
  check('struck down without being taken: the same', struck.dead && struck.told && /palace has heard/.test(struck.toast ?? ''), struck);

  await fresh();
  await take();
  await game.waitGame(1);
  await run(() => {
    const { player, mission } = window.__khanjar;
    const guard = mission.guards.find((g) => g.alive);
    guard.position.copy(player.position);
    guard.position.x += 3;
    guard.alert(player.position);
  });
  const broken = await wait((s) => !s.holding, 2);
  await game.waitGame(1);
  check('a guard who knows breaks the hold, and the man blurts out where the other is', !broken.holding && broken.deskDone
    && !broken.nathuDead && (await heard()).includes(talk[7].text), { broken, lines: await heard() });

  await fresh();
  await run(() => window.__khanjar.mission.target.kill());
  await game.waitGame(0.3);
  await beside(Math.PI);
  await game.waitGame(0.2);
  check('with Mukund dead there is nothing to ask: no blade is offered', !(await offered(TAKE)), (await now()).action);
}

async function hall(t) {
  const { game, fresh, beside, offered, men, table, at, now, wait, eFromBehind } = t;
  const { check, page, run } = game;
  const room = await table('/src/world/fortPalaceRooms.ts', 'HALL');
  const { x0, x1, z0, z1 } = room.lattice;
  const [seatX, seatZ] = room.seat;
  const unawares = () => run(() => window.__khanjar.mission.double.hall.unawares('blade'));

  await fresh();
  const health = () => run(() => window.__khanjar.mission.combat.health);
  const before = await health();
  await at((x0 + x1) / 2, 8, (z0 + z1) / 2);
  await game.waitGame(3);
  const landed = await game.player();
  check('a drop through the broken lattice ends on the sacks unhurt', landed.y < 3 && (await health()) === before, { landed, before, after: await health() });
  check('come on the hall first, the thing to do is there', HALL_OBJECTIVE.test((await now()).objective ?? ''), (await now()).objective);
  await at(seatX, 0, seatZ - 1);
  check('struck from behind by one who came through his roof, he never sees who', await unawares());
  check('the book is not to be taken from a living man', !(await offered(/book/)), (await now()).action);
  await eFromBehind('mukund');
  await game.waitState('escape', 8000);
  check('he can be killed with the desk never asked', !(await men()).mukundAlive && !(await now()).deskDone, await now());
  const loot = await wait((s) => /Take the book/.test(s.action ?? ''), 8);
  await page.keyboard.press('KeyE');
  const toast = await wait((s) => /book is yours/.test(s.toast ?? ''), 3);
  check('the book is taken from him', (await men()).deeds.includes('ledger'), { loot: loot.action, toast: toast.toast });
  await beside(Math.PI);
  await game.waitGame(0.2);
  check('and nothing more is asked of the man at the desk', !(await offered(TAKE)), (await now()).action);

  await fresh();
  await at(seatX, 0, seatZ + 1.1, Math.PI);
  check('face to face, he knows who it is', !(await unawares()));

  await fresh();
  const manned = (warned) => run((warned) => {
    const { trail } = window.__khanjar.mission;
    trail.restore({ ...trail.snapshot(), chase: { phase: 'over', letter: !warned, warned, body: null } });
    return new Promise((done) => setTimeout(() => done(window.__khanjar.mission.hall.map((g) => !g.away)), 300));
  }, warned);
  const [quiet, warned] = [await manned(false), await manned(true)];
  check('two more stand inside only when the runner got away', quiet.every((on) => !on) && warned.length === 2 && warned.every(Boolean), { quiet, warned });
}

async function letter(t) {
  const { game, fresh, men, table, at, now, wait, speed, eFromBehind } = t;
  const { check, page, run } = game;
  const daftar = await table('/src/world/fortPalaceRooms.ts', 'DAFTAR');
  const [seatX, seatZ] = (await table('/src/world/fortPalaceRooms.ts', 'HALL')).seat;
  const [deskX, deskZ] = daftar.desk;
  async function send() {
    await fresh();
    await run(() => {
      const { trail, double } = window.__khanjar.mission;
      trail.restore({ ...trail.snapshot(), chase: { phase: 'over', letter: true, warned: false, body: null } });
      double.restore({ deskDone: true, nathuDead: false, hallEntered: true });
    });
    await game.waitGame(1);
    await at(deskX, 0, deskZ - 1.2);
    const offer = await wait((s) => /Send him the letter/.test(s.action ?? ''), 3);
    await page.keyboard.press('KeyE');
    const toast = await wait((s) => s.toast !== null, 2);
    return { offer: offer.action, toast: toast.toast };
  }
  /** Waits, hurried, out of his way, until he has reached his desk. */
  async function comes() {
    await at(deskX - 5, 0, deskZ - 5);
    await speed(3);
    const end = (await game.gameTime()) + 90;
    let there = false;
    while (!there && (await game.gameTime()) < end) {
      await page.waitForTimeout(100);
      there = await run(() => window.__khanjar.mission.target.arrived);
    }
    await speed(1);
    return there;
  }

  const sent = await send();
  check('at the desk, with the letter, it can be sent him', /Send him the letter/.test(sent.offer ?? '') && /Sent\./.test(sent.toast ?? ''), sent);
  check('he comes out to his desk to read it', await comes(), (await men()).mukund);
  check('and the contract no longer points to the hall', /left the dark hall/.test((await now()).objective ?? ''), (await now()).objective);
  await speed(5);
  await game.waitGame(110);
  await speed(1);
  const home = (await men()).mukund;
  check('left alone, he goes back to his seat', Math.hypot(home[0] - seatX, home[1] - seatZ) < 1.5, home);

  await send();
  await comes();
  await eFromBehind('mukund');
  await game.waitState('escape', 8000);
  check('at his desk he can be struck', !(await men()).mukundAlive, await now());
}

const PLAYS = { hold, strike, hall, letter };
let failed = 0;
for (const part of PARTS) {
  const game = await bootGame({ limit: 420 });
  try {
    await game.begin();
    await game.setInvulnerable(true);
    await PLAYS[part](await atTheDesk({ game, ...qilaPlay(game) }));
    game.check('no page errors', game.errors.length === 0, game.errors.slice(0, 3));
  } catch (err) {
    game.check('the part ran to the end', false, String(err));
  } finally {
    failed += await game.finish();
  }
}
process.exitCode = failed;
