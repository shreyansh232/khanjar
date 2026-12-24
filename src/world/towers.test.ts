// The round towers against what is drawn (fort.ts): a disc of radius r, shaft and walk.
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { PlayerBody, RADIUS } from '../player/body';
import { addLayoutColliders } from './colliders';
import { TOWERS, towerBoxes, type TowerSpec } from './fortLayout';

const fromMiddle = (t: TowerSpec, x: number, z: number): number => Math.hypot(x - t.x, z - t.z);
const towers = TOWERS.map((t) => [t.id, t] as const);

describe('the round towers', () => {
  it.each(towers)('%s has a floor under all of its drawn walk', (_id, t) => {
    const boxes = towerBoxes(t);
    const holes: string[] = [];
    for (let i = 0; i < 1440; i++) {
      const angle = (i / 1440) * Math.PI * 2;
      for (const radius of [0, t.r / 2, t.r - 0.3, t.r - 0.05]) {
        const [x, z] = [t.x + Math.cos(angle) * radius, t.z + Math.sin(angle) * radius];
        if (!boxes.some((b) => x >= b[0] - 1e-6 && x <= b[3] + 1e-6 && z >= b[2] - 1e-6 && z <= b[5] + 1e-6)) holes.push(`${x.toFixed(2)},${z.toFixed(2)}`);
      }
    }
    expect(holes).toEqual([]);
  });

  it.each(towers)('%s has no box standing far out of its stone', (_id, t) => {
    for (const b of towerBoxes(t)) expect(fromMiddle(t, b[3], b[5])).toBeLessThanOrEqual(t.r + 0.1);
  });

  /** A run of three seconds round the tower, steering `lean` into it, from points all round it. */
  it.each(towers)('%s lets a man who leans into it run on round it, and never in', (_id, t) => {
    const world = new CollisionWorld();
    addLayoutColliders(world);
    const [speed, lean, dt] = [4.8, 0.6, 1 / 60];
    // Only the side that stands free of the curtain: away from the fort's middle.
    const clear = Math.atan2(t.z, t.x + 121);
    const position = new Vector3(t.x + Math.cos(clear) * (t.r + 0.5), 0, t.z + Math.sin(clear) * (t.r + 0.5));
    const body = new PlayerBody(position, world);
    let [turned, last, nearest] = [0, clear, Infinity];
    for (let i = 0; i < 45; i++) {
      const a = Math.atan2(position.z - t.z, position.x - t.x);
      const [x, z] = [-Math.sin(a) - Math.cos(a) * lean, Math.cos(a) - Math.sin(a) * lean];
      const length = Math.hypot(x, z);
      body.step(dt, { x: (x / length) * speed, z: (z / length) * speed }, 20);
      const now = Math.atan2(position.z - t.z, position.x - t.x);
      turned += Math.atan2(Math.sin(now - last), Math.cos(now - last));
      last = now;
      nearest = Math.min(nearest, fromMiddle(t, position.x, position.z));
    }
    expect((turned * (t.r + RADIUS)) / (speed * 45 * dt)).toBeGreaterThan(0.6);
    expect(nearest).toBeGreaterThanOrEqual(t.r + RADIUS - 0.01);
  });
});
