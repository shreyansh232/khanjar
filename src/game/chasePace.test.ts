// The chase as a match between two: the real player, holding the real keys down the runner's own road in the real
// world, against the runner as game/chase.ts moves him. No pictures.
import { Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { Input } from '../core/input';
import type { Character, GameContext } from '../core/types';
import { createPlayer } from '../player/player';
import { addLayoutColliders } from '../world/colliders';
import { Chase } from './chase';
import { CourtRunner } from './courtRunner';
import { RUNNER_ROAD } from './runnerRoad';

const DT = 1 / 60;
const NOTHING = (): undefined => undefined;
/** Has the members given; any other is a function that does nothing. */
const fake = <T extends object>(members: object): T =>
  new Proxy(members, { get: (target, key) => Reflect.get(target, key) ?? NOTHING }) as T;

/** A figure with the limbs a ledge climb asks for. */
function rig(): Object3D {
  const root = new Object3D();
  for (const name of ['hand_l', 'hand_r', 'foot_l', 'foot_r']) root.add(Object.assign(new Object3D(), { name }));
  return root;
}

const CORNERS = RUNNER_ROAD.map(({ to: [x, , z] }) => ({ x, z }));
/** How fast the mouse turns him, rad/s. */
const TURN = 5;

interface Man {
  /** Seconds from the cry before he moves. */
  react: number;
  /** Free-running (Shift and Space), or only running. */
  free: boolean;
  /** Once, at this corner, he stands for this long, s: what a fall costs. */
  lost?: { corner: number; seconds: number };
}

/** Plays one chase out; how it ended, how much of the runner's road was run by then, and the two it left behind. */
function chaseBy({ react, free, lost }: Man) {
  const down = new Set<string>();
  let pressed = new Set<string>();
  const input = fake<Input>({
    moveAxes: () => ({ forward: down.has('KeyW') ? 1 : 0, strafe: 0 }), isDown: (code: string) => down.has(code),
    wasPressed: (code: string) => pressed.has(code), mouseDelta: () => ({ x: 0, y: 0 }),
  });
  const collision = new CollisionWorld();
  addLayoutColliders(collision);
  const ctx = {
    camera: new PerspectiveCamera(), scene: new Scene(), collision, input,
    characters: { create: () => fake<Character>({ root: rig() }) },
  } as unknown as GameContext;
  const player = createPlayer(ctx, new Vector3());
  player.teleport(-22.8, 0, -90.4, Math.PI);
  const camera = (player as unknown as { camera: { yaw: number } }).camera;
  const figure = new CourtRunner(ctx);
  const chase = new Chase(ctx, player, figure, NOTHING, []);
  figure.takeUp();
  chase.begin(true);

  const road = [{ x: -24, z: -96 }, ...CORNERS];
  const length = road.slice(2).reduce((sum, c, i) => sum + Math.hypot(c.x - road[i + 1].x, c.z - road[i + 1].z), 0);
  let run = 0;
  let corner = 0;
  let still = 0;
  const p = player.position;
  const was = p.clone();
  const runner = figure.body.position.clone();
  for (let t = 0; t < 120 && !chase.letter && !chase.warned; t += DT) {
    const at = road[corner];
    const next = road[corner + 1];
    // A corner is done with near it, or a little past it on the way to the next.
    const past = next && (p.x - at.x) * (next.x - at.x) + (p.z - at.z) * (next.z - at.z) > 0;
    if (next && player.mode === 'ground' && Math.hypot(at.x - p.x, at.z - p.z) < (past ? 3.5 : 1.2)) {
      corner++;
      if (lost?.corner === corner) still = lost.seconds;
    }
    const want = Math.atan2(road[corner].x - p.x, road[corner].z - p.z);
    const off = Math.atan2(Math.sin(want - camera.yaw), Math.cos(want - camera.yaw));
    camera.yaw += Math.max(-TURN * DT, Math.min(TURN * DT, off));
    still -= DT;
    // Setting off again from a standstill he looks where he is going first.
    const aiming = lost !== undefined && player.mode === 'ground' && was.distanceTo(p) / DT < 1 && Math.abs(off) > 0.12;
    was.copy(p);
    const before = new Set(down);
    down.clear();
    if (t >= react && !aiming && !(still > 0 && player.mode === 'ground')) {
      for (const key of free ? ['KeyW', 'ShiftLeft', 'Space'] : ['KeyW', 'ShiftLeft']) down.add(key);
    }
    pressed = new Set([...down].filter((key) => !before.has(key)));
    player.update(DT);
    chase.update(DT, true);
    if (!chase.warned) {
      run += Math.hypot(figure.body.position.x - runner.x, figure.body.position.z - runner.z);
      runner.copy(figure.body.position);
    }
  }
  return { caught: chase.letter, share: run / length, chase, runner: figure.body.position };
}

describe('the chase', () => {
  it('ends in a catch, well short of the gate, for a man who free-runs after him', () => {
    for (const react of [0.6, 1.8]) {
      const { caught, share } = chaseBy({ react, free: true });
      expect(caught).toBe(true);
      expect(share).toBeGreaterThan(0.35);
      expect(share).toBeLessThan(0.8);
    }
  });

  it('can still be won by a man who loses six seconds on the way', () => {
    for (const corner of [10, 18, 26]) expect(chaseBy({ react: 1, free: true, lost: { corner, seconds: 6 } }).caught).toBe(true);
  });

  it('leaves the runner squatting only while the letter is read, then sends him back the way he came', () => {
    const { chase, runner } = chaseBy({ react: 0.6, free: true });
    const taken = runner.clone();
    const wait = (seconds: number): void => {
      for (let t = 0; t < seconds; t += DT) chase.update(DT, true);
    };
    wait(11);
    expect(runner.distanceTo(taken)).toBeLessThan(0.5);
    wait(5);
    expect(runner.distanceTo(taken)).toBeGreaterThan(5);
  });

  it('cannot be won without free-running', () => {
    expect(chaseBy({ react: 0.6, free: false }).caught).toBe(false);
  });
});
