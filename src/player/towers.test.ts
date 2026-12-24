// The player's body against the round towers of the whole world: into the corners they make with the walls,
// along them at speed, on top of them and over their rims.
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { type Collider, CollisionWorld } from '../core/collision';
import { addLayoutColliders } from '../world/colliders';
import { RAMPART, TOWERS, type TowerSpec } from '../world/fortLayout';
import { PlayerBody, RADIUS } from './body';
import { MOVE } from './locomotion';
import { edgeAhead } from './parkour';

const DT = 1 / 60;
const world = new CollisionWorld();
addLayoutColliders(world);

interface P { x: number; z: number }
const unit = (x: number, z: number): P => ({ x: x / (Math.hypot(x, z) || 1), z: z / (Math.hypot(x, z) || 1) });
/** Walls and goods that stand in the way of a man on the ground. */
const flat = (c: Collider): boolean => !c.round && c.box.max.y > 0.45 && c.box.min.y < 1.8;

/** How deep the footprint at (x, z) is in the tower's stone, and in the worst flat box, m. */
function depth(t: TowerSpec, x: number, z: number): { stone: number; wall: number } {
  const dx = Math.min(x + RADIUS, Math.max(x - RADIUS, t.x)) - t.x;
  const dz = Math.min(z + RADIUS, Math.max(z - RADIUS, t.z)) - t.z;
  let wall = 0;
  for (const c of world.near(x, z, 1)) {
    if (!flat(c)) continue;
    const over = Math.min(x + RADIUS - c.box.min.x, c.box.max.x - x + RADIUS, z + RADIUS - c.box.min.z, c.box.max.z - z + RADIUS);
    wall = Math.max(wall, over);
  }
  return { stone: t.r - Math.hypot(dx, dz), wall };
}

const isFree = (t: TowerSpec, x: number, z: number): boolean => depth(t, x, z).stone <= 0 && depth(t, x, z).wall <= 0;

/** Where a flat face runs into the round of `t`, with the way out between the two. */
function corners(t: TowerSpec): Array<{ at: P; out: P }> {
  const found: Array<{ at: P; out: P }> = [];
  for (const c of world.near(t.x, t.z, t.r + 1)) {
    if (!flat(c)) continue;
    const { min, max } = c.box;
    const faces = [[0, min.x, -1], [0, max.x, 1], [1, min.z, -1], [1, max.z, 1]] as const;
    for (const [axis, plane, side] of faces) {
      const past = plane - (axis === 0 ? t.x : t.z);
      if (Math.abs(past) >= t.r) continue;
      for (const way of [-1, 1]) {
        const along = (axis === 0 ? t.z : t.x) + way * Math.sqrt(t.r ** 2 - past ** 2);
        if (along < (axis === 0 ? min.z : min.x) || along > (axis === 0 ? max.z : max.x)) continue;
        const at = axis === 0 ? { x: plane, z: along } : { x: along, z: plane };
        const radial = unit(at.x - t.x, at.z - t.z);
        const out = unit((axis === 0 ? side : 0) + radial.x, (axis === 1 ? side : 0) + radial.z);
        if (isFree(t, at.x + out.x * 1.2, at.z + out.z * 1.2)) found.push({ at, out });
      }
    }
  }
  return found;
}

/** Holds one heading for `seconds`; returns every position along the way. */
function hold(body: PlayerBody, way: P, speed: number, seconds: number): Vector3[] {
  const path: Vector3[] = [];
  for (let i = 0; i < seconds / DT; i++) {
    body.step(DT, { x: way.x * speed, z: way.z * speed }, MOVE.airAccel * 5);
    path.push(body.position.clone());
  }
  return path;
}

describe('the corner between a tower and a wall', () => {
  it.each(TOWERS.map((t) => [t.id, t] as const))('%s: run into from anywhere, he stands quiet, outside both, and can leave', (_id, t) => {
    const wrong: string[] = [];
    let runs = 0;
    for (const { at, out } of corners(t)) {
      for (let degrees = -75; degrees <= 75; degrees += 15) {
        const turn = (degrees * Math.PI) / 180;
        const back = { x: out.x * Math.cos(turn) - out.z * Math.sin(turn), z: out.x * Math.sin(turn) + out.z * Math.cos(turn) };
        const from = { x: at.x + back.x * 2.5, z: at.z + back.z * 2.5 };
        if (!isFree(t, from.x, from.z)) continue;
        runs++;
        const body = new PlayerBody(new Vector3(from.x, 0, from.z), world);
        const heading = { x: -back.x, z: -back.z };
        const path = hold(body, heading, MOVE.runSpeed, 3);
        // He is still coming to rest, or running on: the half second after one more shows which.
        const after = hold(body, heading, MOVE.runSpeed, 1.5);
        const name = `${at.x.toFixed(1)},${at.z.toFixed(1)} ${degrees}`;
        const inside = Math.max(...[...path, ...after].map((p) => Math.max(depth(t, p.x, p.z).stone, depth(t, p.x, p.z).wall)));
        if (inside > 0.01) wrong.push(`${name} inside by ${inside.toFixed(3)}`);
        const last = after.slice(-30);
        const moves = last.slice(1).map((p, i) => p.clone().sub(last[i]));
        const stood = last[0].distanceTo(last[last.length - 1]) < 0.1;
        const shook = moves.some((m, i) => (stood ? m.length() > 0.005 : i > 0 && m.length() > 0.005 && m.dot(moves[i - 1]) < 0));
        if (shook) wrong.push(`${name} trembles`);
        const stop = body.position.clone();
        hold(body, back, MOVE.runSpeed, 1);
        if (body.position.distanceTo(stop) < 1.5) wrong.push(`${name} held fast`);
      }
    }
    expect(wrong).toEqual([]);
    expect(runs).toBeGreaterThan(0);
  });
});

describe('along a tower at 45 degrees to it', () => {
  it.each(TOWERS.flatMap((t) => [MOVE.runSpeed, MOVE.sprintSpeed].map((v) => [t.id, v, t] as const)))('%s at %s m/s keeps half his speed all the way', (_id, speed, t) => {
    let slowest = Infinity;
    let covered = 0;
    for (let start = 0; start < 360; start += 10) {
      for (const turn of [-1, 1]) {
        const a0 = (start * Math.PI) / 180;
        const position = new Vector3(t.x + Math.cos(a0) * (t.r + 0.5), 0, t.z + Math.sin(a0) * (t.r + 0.5));
        if (!isFree(t, position.x, position.z)) continue;
        const body = new PlayerBody(position, world);
        for (let i = 0; i < 90; i++) {
          const a = Math.atan2(position.z - t.z, position.x - t.x);
          // Stop measuring where the next metre of the round runs into a wall: that is a corner, tried above.
          const ahead = a + (turn * 1) / t.r;
          if (!isFree(t, t.x + Math.cos(ahead) * (t.r + 0.45), t.z + Math.sin(ahead) * (t.r + 0.45))) break;
          const way = unit(-Math.sin(a) * turn - Math.cos(a), Math.cos(a) * turn - Math.sin(a));
          body.step(DT, { x: way.x * speed, z: way.z * speed }, 20);
          if (i >= 20) {
            slowest = Math.min(slowest, body.groundSpeed / speed);
            covered++;
          }
        }
      }
    }
    expect(covered).toBeGreaterThan(60);
    expect(slowest).toBeGreaterThanOrEqual(0.5);
  });
});

describe('the top of a tower', () => {
  const towers = TOWERS.map((t) => [t.id, t] as const);

  it.each(towers)('%s carries him to 5 cm from the rim', (_id, t) => {
    const fallen: string[] = [];
    for (let i = 0; i < 720; i++) {
      const a = (i / 720) * Math.PI * 2;
      for (const radius of [t.r - 1, t.r - 0.3, t.r - 0.05]) {
        const position = new Vector3(t.x + Math.cos(a) * radius, RAMPART, t.z + Math.sin(a) * radius);
        const body = new PlayerBody(position, world);
        body.step(DT, { x: 0, z: 0 }, 20);
        if (position.y < RAMPART - 1e-6 || body.mode !== 'ground') fallen.push(`${position.x.toFixed(2)},${position.z.toFixed(2)}`);
      }
    }
    expect(fallen).toEqual([]);
  });

  it.each(towers)('%s lets him fall only once he is over the rim, which free-run sees as an edge', (_id, t) => {
    const clear = Math.atan2(t.z, t.x + 121);
    let tried = 0;
    for (let k = -4; k <= 4; k++) {
      const a = clear + k * 0.12;
      const out = { x: Math.cos(a), z: Math.sin(a) };
      const at = (radius: number): Vector3 => new Vector3(t.x + out.x * radius, RAMPART, t.z + out.z * radius);
      if (world.groundAt(at(t.r + 1).x, at(t.r + 1).z, RAMPART, RADIUS) > RAMPART - 1) continue;
      tried++;
      expect(edgeAhead((x, z, y) => world.groundAt(x, z, y, RADIUS / 2), at(t.r - 0.2), out, RADIUS)).toBe(true);
      const body = new PlayerBody(at(t.r - 1), world);
      let left = 0;
      for (let i = 0; i < 120 && body.position.y > RAMPART - 0.5; i++) {
        body.step(DT, { x: out.x * MOVE.walkSpeed, z: out.z * MOVE.walkSpeed }, 20);
        if (!left && body.mode === 'air') left = Math.hypot(body.position.x - t.x, body.position.z - t.z);
      }
      expect(body.position.y).toBeLessThan(RAMPART - 0.5);
      expect(left).toBeGreaterThan(t.r);
    }
    expect(tried).toBeGreaterThan(0);
  });
});
