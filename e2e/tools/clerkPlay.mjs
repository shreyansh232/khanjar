// What the clerk suite does over and over: read where the story stands and wait for it, take pictures, go the known way
// from the start to the pigeon and on to the porters, and watch the man from the roofs.
import { join } from 'node:path';
import { leaveFor } from './leave.mjs';
import { travel } from './travel.mjs';

const onARoof = (above) => `p.position.y > ${above} && p.mode === 'ground'`;
const ON_THE_GROUND = "p.position.y < 0.5 && p.mode === 'ground'";
/** Over the wall at the end of the bazaar and two leaps across the roofs to the pigeon's basket. */
const WALL_FOOT = { x: -2.6, z: -32 };
const TO_THE_BASKET = [
  { to: [-9, -32.3], until: 'p.onRoof && p.position.y > 5.8' },
  { to: [-9, -33], gait: 'walk' },
  { to: [-9, -20], until: `p.position.z > -24 && ${onARoof(6.8)}` },
  { to: [-7, -21], gait: 'walk' },
  { to: [-24, -21], until: `p.position.x < -18 && ${onARoof(7.8)}` },
  { to: [-27.2, -21.2], gait: 'walk' },
];
/** Down into the street short of the crossing, where a man stands to hear the porters. */
const DOWN_TO_THE_STREET = [{ to: [-20, -12] }, { to: [-14, -6] }, { to: [-10, 2], until: ON_THE_GROUND }];
const LISTENING_AT = { x: 3.6, z: 1.2 };
/** Or over the roofs to the one that looks down on them. */
const ABOVE_THE_PORTERS = [{ to: [-8, -20] }, { to: [-4.5, -20] }, { to: [6, -20] }, { to: [6, -10] }, { to: [6, -4], gait: 'run' }];

export function clerkPlay(game, pictures) {
  const { page, run } = game;

  const now = () => run(() => {
    const text = (selector) => {
      const el = document.querySelector(selector);
      return el && !el.closest('.kh-hidden') && !el.classList.contains('kh-hidden') ? el.textContent.trim() : null;
    };
    const { mission, story, player } = window.__khanjar;
    const k = mission.trail.kesho;
    return {
      step: mission.step, state: mission.state, kesho: { x: k.position.x, z: k.position.z }, mode: k.quarry.mode, leg: k.quarry.leg, doubt: k.doubt, lost: k.lost,
      alive: k.alive, objective: text('.kh-objective p'), heard: text('.kh-overheard'), toast: text('.kh-toast'), slip: text('.kh-slip'), action: text('.kh-action'), strike: text('.kh-prompt:not(.kh-action)'),
      goal: document.querySelector('.kh-safehouse:not(.kh-hidden) .kh-marker-label')?.textContent ?? null, hasPass: mission.hasPass, runnerGone: mission.trail.runner.gone,
      checkpoint: mission.checkpoint, scene: story.playing, mukund: mission.target.present, me: { x: player.position.x, y: player.position.y, z: player.position.z },
    };
  });
  const at = (x, y, z, yaw = 0) => run(([x, y, z, yaw]) => window.__khanjar.player.teleport(x, y, z, yaw), [x, y, z, yaw]);
  const speed = (n) => run((n) => { window.__khanjar.timeScale = n; }, n);

  /**
   * Keeps in the page, frame by frame, what Kesho has done and what has been overheard: a look from here now and then
   * would miss what happens while a picture is being taken.
   */
  const record = () => run(() => {
    const { mission } = window.__khanjar;
    const seen = (window.__seen = { modes: [], lines: [], doubt: 0, lost: false });
    const update = mission.update;
    mission.update = (dt) => {
      update.call(mission, dt);
      const { kesho } = mission.trail;
      if (seen.modes.at(-1) !== kesho.quarry.mode) seen.modes.push(kesho.quarry.mode);
      const line = document.querySelector('.kh-overheard:not(.kh-hidden)')?.textContent.trim();
      if (line && seen.lines.at(-1) !== line) seen.lines.push(line);
      seen.doubt = Math.max(seen.doubt, kesho.doubt);
      seen.lost ||= kesho.lost;
    };
  });
  const recorded = () => run(() => window.__seen);
  /** Whether every line of the talk `id` (game/leads.ts) is among what was heard. */
  const heardOut = async (heard, id) => {
    const leads = await game.table('/src/game/leads.ts', 'LEADS');
    return leads.find((lead) => lead.id === id).lines.every(({ text }) => heard.some((line) => line.includes(text)));
  };

  /** Waits (game time) until `pred(now())` holds. */
  async function wait(pred, seconds) {
    const end = (await game.gameTime()) + seconds;
    let s = await now();
    while (!pred(s) && (await game.gameTime()) < end) {
      await page.waitForTimeout(100);
      s = await now();
    }
    return s;
  }

  /** Turns the view to Kesho (from `dip` above) and takes the picture. */
  async function picture(name, dip = 0.25) {
    await run((dip) => {
      const { player, mission } = window.__khanjar;
      const k = mission.trail.kesho.position;
      player.camera.yaw = Math.atan2(k.x - player.position.x, k.z - player.position.z);
      player.camera.pitch = dip;
    }, dip);
    await page.waitForTimeout(450);
    await page.screenshot({ path: join(pictures, `${name}.png`), timeout: 60_000 });
  }

  async function skipScene() {
    await page.waitForTimeout(400);
    while ((await now()).scene) {
      await page.keyboard.down('Enter');
      await page.waitForTimeout(1600);
      await page.keyboard.up('Enter');
      await page.waitForTimeout(300);
    }
  }

  const walkTo = (x, z, seconds = 30) => leaveFor(page, { x, z }, { run: 'never', seconds });

  /** Walks him straight at Kesho with his own key until he is within `reach` of him. */
  const closeOn = (reach) => run((reach) => new Promise((done) => {
    const { player, mission } = window.__khanjar;
    const to = mission.trail.kesho.position;
    const keys = player.ctx.input.down;
    const end = window.__gameTime + 8;
    window.__onFrame = () => {
      player.camera.yaw = Math.atan2(to.x - player.position.x, to.z - player.position.z);
      const near = Math.hypot(to.x - player.position.x, to.z - player.position.z) <= reach;
      keys[near ? 'delete' : 'add']('KeyW');
      if (!near && window.__gameTime < end) return;
      keys.delete('KeyW');
      window.__onFrame = undefined;
      done(near);
    };
  }), reach);

  async function letThePigeonGo() {
    await page.keyboard.press('KeyE');
    await skipScene();
  }

  /** The pigeon without the climb, for what is checked after it. */
  async function sendThePigeon() {
    await at(-27.2, 8, -21.2);
    await game.waitGame(0.5);
    await letThePigeonGo();
  }

  /** The first step as a player does it: up to the basket from the start, by the known way. */
  async function climbAndSend() {
    const walk = await leaveFor(page, WALL_FOOT, { run: 'never', seconds: 30 });
    const up = await travel(page, TO_THE_BASKET);
    await letThePigeonGo();
    return { ok: walk.out && up.ok, walk: walk.trail, up };
  }

  /** From the basket to where the porters are heard: by the street, or over the roofs. */
  async function toThePorters(way) {
    if (way === 'roofs') return travel(page, ABOVE_THE_PORTERS);
    const down = await travel(page, DOWN_TO_THE_STREET);
    const walk = await walkTo(LISTENING_AT.x, LISTENING_AT.z, 40);
    return { ok: down.ok && walk.out, down, walk: walk.trail };
  }

  /** A fresh attempt: the overlook is known by now, so the contract opens on the clerk. */
  async function again() {
    await game.restart();
    await skipScene();
    await game.waitGame(0.3);
  }

  /** Lets him fall for good and takes what the end page offers; returns the words on the button. */
  async function fallAndGoOn() {
    await speed(1);
    await run(() => window.__realKill());
    await game.waitState('failed');
    await page.waitForTimeout(1300);
    const offered = await page.locator('#resume').textContent();
    await page.click('#resume');
    await game.waitState('stalk');
    await game.waitGame(0.5);
    return offered;
  }

  /**
   * Stands Arman on a roof he can watch Kesho from, moving him only when the one he is on has lost the man; false if no
   * roof within reach can see him just now.
   */
  const watchFromARoof = () => run(() => {
    const { player, mission, collision } = window.__khanjar;
    const k = mission.trail.kesho.position;
    const Point = k.constructor;
    const sees = (x, y, z) => collision.lineOfSight(new Point(x, y + 1.6, z), new Point(k.x, k.y + 1.2, k.z));
    const { x: px, y: py, z: pz } = player.position;
    if (player.onRoof && Math.hypot(k.x - px, k.z - pz) < 18 && sees(px, py, pz)) return true;
    for (let reach = 4; reach <= 16; reach++) {
      for (let i = 0; i < 24; i++) {
        const bearing = (i / 24) * Math.PI * 2;
        const x = k.x + Math.sin(bearing) * reach;
        const z = k.z + Math.cos(bearing) * reach;
        const y = collision.groundAt(x, z, 20, 0.3);
        if (y < 5 || !sees(x, y, z)) continue;
        player.teleport(x, y, z, bearing + Math.PI);
        return true;
      }
    }
    return false;
  });

  /** Follows him over the roofs until he is in his yard; `unseen` counts the looks on which no roof could see him. */
  async function followAbove(seconds, each) {
    const worst = { doubt: 0, lost: false, looks: 0, unseen: 0 };
    const end = (await game.gameTime()) + seconds;
    let s = await now();
    while (s.mode !== 'arrived' && (await game.gameTime()) < end) {
      worst.looks++;
      if (!(await watchFromARoof())) worst.unseen++;
      await page.waitForTimeout(400);
      s = await now();
      worst.doubt = Math.max(worst.doubt, s.doubt);
      worst.lost ||= s.lost;
      await each?.(s);
    }
    return { ...worst, s };
  }

  return {
    now, at, speed, record, recorded, heardOut, wait, picture, skipScene, walkTo, closeOn, sendThePigeon, climbAndSend, toThePorters, again, fallAndGoOn, followAbove,
  };
}
