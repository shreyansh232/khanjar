// Brings the game to the moment the chase begins and plays it with the player's own keys, along the runner's road.
import { travel } from './travel.mjs';

/** The runner's road as a man on his heels takes it, from the floor of the yard (game/runnerRoad.ts has every step). */
export const ROAD = [
  [-24, -96], [-17, -96.6], [-16.4, -95], [-16.4, -86.5], [-14.4, -82], [-7.5, -82], [-5.4, -79], [-4.5, -71], [-3.4, -67.3],
  [2.2, -67.4], [6, -65.6], [6, -58], [6.2, -54.4], [8, -46.4], [8, -40], [8, -28.4], [6, -22], [4.4, -20], [-4.4, -20],
  [-13.4, -20], [-18, -20], [-27.6, -20], [-32, -20], [-41.6, -21], [-46, -20], [-49, -17.4], [-50, -13], [-55.6, -9.5],
  [-59, -8.4], [-66, -2], [-76, 0],
];
/** Behind Kesho as he counts his passes, in the yard. */
const BEHIND_HIM = [-22.8, 0, -90.4];

/** Kesho home in his yard; `talked`: heard out, the runner gone up to his roof and only the pass left to lift. */
export function atTheYard(game, { talked = true } = {}) {
  return game.run((talked) => {
    const { trail } = window.__khanjar.mission;
    const state = trail.snapshot();
    // Home is the last corner of his road: short of it he would still count himself followed, and lost.
    const leg = trail.kesho.quarry.road.waypoints.length - 1;
    trail.restore({ ...state, talked, kesho: { ...state.kesho, leg, mode: 'arrived', at: [-22.8, -91.5], facing: Math.PI, counting: talked } });
  }, talked);
}

export async function lift(game) {
  await atTheYard(game);
  await game.run(([x, y, z]) => window.__khanjar.player.teleport(x, y, z, Math.PI), BEHIND_HIM);
  await game.page.waitForTimeout(300);
  await game.page.keyboard.press('KeyE');
}

export const chaseNow = (game) => game.run(() => {
  const { mission, player } = window.__khanjar;
  const { chase, runner } = mission.trail;
  const at = runner.body.position;
  return {
    on: chase.on, letter: chase.letter, warned: chase.warned, step: mission.step, checkpoint: mission.checkpoint,
    runner: [+at.x.toFixed(1), +at.y.toFixed(1), +at.z.toFixed(1)], alive: runner.body.alive,
    gap: +at.distanceTo(player.position).toFixed(1), saying: mission.trail.saying?.text ?? null,
  };
});

/** A corner is done with near it, or a little past it on the way to the next: nobody turns back to touch a corner. */
function reached([x, z], next) {
  const near = (reach) => `Math.hypot(${x} - p.position.x, ${z} - p.position.z) < ${reach}`;
  const past = next ? `(p.position.x - ${x}) * ${next[0] - x} + (p.position.z - ${z}) * ${next[1] - z} > 0 && ${near(3.5)}` : 'false';
  return `p.mode === 'ground' && (${near(1.2)} || (${past}))`;
}

/** Free-runs his road from the corner `from` until the runner has given up the letter or the road is done. */
export async function giveChase(game, { from = 0, road = ROAD, gait = 'free' } = {}) {
  const legs = road.slice(from).map(([x, z], i) => ({
    to: [x, z], gait, until: `window.__khanjar.mission.trail.chase.letter || (${reached([x, z], road[from + i + 1])})`,
  }));
  return travel(game.page, legs, { seconds: 14 });
}
