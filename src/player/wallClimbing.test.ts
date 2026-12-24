import { Box3, Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { Input } from '../core/input';
import { facePoint, ledgeFaceOf } from '../world/ledges';
import { PlayerBody } from './body';
import { inputDirection } from './locomotion';
import { outAt } from './ledgePose';
import { WallClimbing } from './wallClimbing';

/** A body hanging on the east wall of b13, 1.2 m from its corner, with the camera behind it. `pressed`: keys just tapped. */
function hanging(pressed: (code: string) => boolean = () => false): { body: PlayerBody; climbing: WallClimbing; cameraYaw: number } {
  const rig = new Object3D();
  for (const name of ['hand_l', 'hand_r', 'foot_l', 'foot_r']) {
    const hand = new Object3D();
    hand.name = name;
    rig.add(hand);
  }
  const collision = new CollisionWorld();
  const input = { wasPressed: pressed, isDown: () => false } as unknown as Input;
  const face = ledgeFaceOf('b13', { x: 1, z: 0 })!;
  const at = facePoint(face, face.width / 2 - 1.2, face.rows[1].feet, 0.35);
  const body = new PlayerBody(new Vector3(at.x, at.y, at.z), collision);
  body.lastWall = { box: new Box3(new Vector3(face.origin.x - 10, 0, -50), new Vector3(face.origin.x, 9, 50)), climbable: true, tag: 'b13' };
  body.mode = 'air';
  const climbing = new WallClimbing(collision, input, rig);
  expect(climbing.tryGrab(body, { x: -1, z: 0 }, false, { forward: 1, strafe: 0 })).toBe(true);
  return { body, climbing, cameraYaw: body.yaw };
}

describe('holding a direction round a corner', () => {
  it('carries on along the next wall, wherever the camera is still looking from', () => {
    const { body, climbing, cameraYaw } = hanging();
    const step = (strafe: number): void => {
      climbing.update(body, 1 / 60, inputDirection(cameraYaw, 0, strafe), { forward: 0, strafe });
    };
    for (let i = 0; i < 90; i++) step(0);
    const yaw = body.yaw;
    const [from, on] = [{ x: 1, z: 0 }, { x: 0, z: -1 }].map((normal) => ledgeFaceOf('b13', normal)!);
    let nearest = Infinity;
    for (let i = 0; i < 210; i++) {
      step(1);
      // Off the wall he came along, or off the one he goes on to: his body keeps clear of the corner between them.
      nearest = Math.min(nearest, Math.max(outAt(from, body.position), outAt(on, body.position)));
    }
    expect(nearest).toBeGreaterThan(0.25);
    for (let i = 0; i < 60; i++) step(0);
    expect(body.mode).toBe('climb');
    expect(Math.cos(body.yaw - yaw)).toBeCloseTo(0);
    expect(body.position.y).toBeGreaterThan(3);
  });
});

describe('jumping at a wall with goods in front of it', () => {
  /** On the goods, against the wall of b13; `isDown`: Space is held. */
  const onGoods = (isDown: () => boolean, pressed: () => boolean): { body: PlayerBody; climbing: WallClimbing } => {
    const rig = new Object3D();
    for (const name of ['hand_l', 'hand_r', 'foot_l', 'foot_r']) rig.add(Object.assign(new Object3D(), { name }));
    const collision = new CollisionWorld();
    const face = ledgeFaceOf('b13', { x: 1, z: 0 })!;
    const at = facePoint(face, 3, 0.85, 0.25);
    const body = new PlayerBody(new Vector3(at.x, at.y, at.z), collision);
    body.lastWall = { box: new Box3(new Vector3(face.origin.x - 10, 0, -50), new Vector3(face.origin.x, 9, 50)), climbable: true, tag: 'b13' };
    return { body, climbing: new WallClimbing(collision, { wasPressed: pressed, isDown } as unknown as Input, rig) };
  };
  const grabs = ({ body, climbing }: ReturnType<typeof onGoods>): boolean => climbing.tryGrab(body, { x: -1, z: 0 }, false, { forward: 1, strafe: 0 });

  it('goes on up while Space is held', () => {
    const he = onGoods(() => true, () => false);
    he.climbing.tick(1 / 60);
    expect(grabs(he)).toBe(true);
  });

  it('remembers a tap for as long as it takes him to get onto them, and no longer', () => {
    let tapped = true;
    const he = onGoods(() => false, () => tapped);
    he.climbing.tick(1 / 60);
    tapped = false;
    for (let i = 0; i < 60; i++) he.climbing.tick(1 / 60, true);
    expect(grabs(he)).toBe(true);
    const late = onGoods(() => false, () => false);
    late.climbing.tick(1 / 60);
    expect(grabs(late)).toBe(false);
  });
});

describe('a tap on Space shorter than a frame, on a wall', () => {
  /** Hangs him still, taps Space on one frame with `forward` held, and lets a second go by. */
  function tap(forward: number): { body: PlayerBody; from: Vector3 } {
    let tapped = false;
    const { body, climbing, cameraYaw } = hanging((code) => tapped && code === 'Space');
    const step = (ahead: number): void => {
      climbing.update(body, 1 / 60, inputDirection(cameraYaw, ahead, 0), { forward: ahead, strafe: 0 });
    };
    for (let i = 0; i < 90; i++) step(0);
    const from = body.position.clone();
    tapped = true;
    step(forward);
    tapped = false;
    for (let i = 0; i < 60 && body.mode === 'climb'; i++) step(0);
    return { body, from };
  }

  it('climbs him on up', () => {
    const { body, from } = tap(0);
    expect(body.mode).toBe('climb');
    expect(body.position.y).toBeGreaterThan(from.y + 0.3);
  });

  it('with S held, kicks him off the wall', () => {
    const { body } = tap(-1);
    expect(body.mode).toBe('air');
  });
});
