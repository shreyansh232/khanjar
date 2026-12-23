import { Group, PerspectiveCamera, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { Character, GameContext } from '../core/types';
import { DistrictFolk, FOLK_TUNING } from './districtFolk';

function still(): Character {
  return { root: new Group(), play: () => {}, matchSpeed: () => {}, setLimbTargets: () => {}, standOn: () => {}, onFootfall: () => {}, update: () => {} } as unknown as Character;
}

function cityAt(x: number, z: number, lookX: number, lookZ: number): { folk: DistrictFolk; look: (x: number, z: number, tx: number, tz: number) => void } {
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 1500);
  const look = (cx: number, cz: number, tx: number, tz: number): void => {
    camera.position.set(cx, 2, cz);
    camera.lookAt(tx, 2, tz);
    camera.updateMatrixWorld();
  };
  look(x, z, lookX, lookZ);
  const ctx = { scene: new Scene(), camera, collision: new CollisionWorld(), characters: { create: still } } as unknown as GameContext;
  return { folk: new DistrictFolk(ctx, new Map()), look };
}

const far = (folk: DistrictFolk, x: number, z: number): number => Math.max(...folk.present.map((b) => Math.hypot(b.position.x - x, b.position.z - z)));

describe('DistrictFolk', () => {
  it('fills the places round the camera and never more than the company', () => {
    const { folk } = cityAt(-88, 74, -88, 200);
    for (let i = 0; i < 20; i++) folk.update(0.5);
    expect(folk.present.length).toBeGreaterThan(12);
    expect(folk.present.length).toBeLessThanOrEqual(FOLK_TUNING.company);
    expect(folk.present.every((b) => b.character.root.visible)).toBe(true);
    expect(folk.bodies.filter((b) => b.character.root.visible).length).toBe(folk.present.length);
  });

  it('follows the camera to another quarter', () => {
    const { folk, look } = cityAt(-88, 74, -88, 200);
    for (let i = 0; i < 20; i++) folk.update(0.5);
    look(64, 2, 64, 200);
    for (let i = 0; i < 20; i++) folk.update(0.5);
    expect(folk.present.length).toBeGreaterThan(8);
    expect(far(folk, 64, 2)).toBeLessThan(FOLK_TUNING.release + 5);
  });

  it('puts nobody down in plain view close by', () => {
    // Nothing blocks the view in this empty world. Walk in from beyond everyone's reach, as a player would.
    const { folk, look } = cityAt(-88, -100, -88, 100);
    folk.reset();
    look(-88, -900, -88, 100);
    folk.update(1);
    for (let z = -900; z <= 40; z += 10) { look(-88, z, -88, 100); folk.update(0.5); }
    const before = new Set(folk.present);
    look(-88, 48, -88, 100);
    folk.update(0.5);
    const camera = { x: -88, z: 48 };
    const inFront = folk.present.filter((b) => !before.has(b) && b.position.z > camera.z + 4 && Math.abs(b.position.x - camera.x) < (b.position.z - camera.z) * 0.6);
    for (const b of inFront) expect(Math.hypot(b.position.x - camera.x, b.position.z - camera.z)).toBeGreaterThan(FOLK_TUNING.faint - 5);
  });

  it('peoples a place at once when the camera cuts to it', () => {
    const { folk, look } = cityAt(-88, -900, -88, 100);
    folk.update(1);
    look(-88, 40, -88, 100);
    folk.update(1);
    expect(folk.present.filter((b) => b.position.z > 40 && b.position.z < 110).length).toBeGreaterThan(8);
  });

  it('sends some home, out of sight, while the machine cannot keep up', () => {
    const { folk, look } = cityAt(-88, 74, -88, 200);
    for (let i = 0; i < 120; i++) folk.update(0.2);
    expect(folk.present.length).toBeGreaterThan(FOLK_TUNING.core);
    folk.strained = true;
    look(-88, 74, -88, -200);
    for (let i = 0; i < 20; i++) folk.update(0.5);
    expect(folk.present.length).toBeLessThanOrEqual(FOLK_TUNING.core);
    expect(folk.present.length).toBeGreaterThan(5);
  });

  it('starts with a part of the company and lets the rest join', () => {
    const { folk } = cityAt(-88, 74, -88, 200);
    expect(folk.bodies.length).toBe(FOLK_TUNING.core);
    for (let i = 0; i < 200; i++) folk.update(0.1);
    expect(folk.bodies.length).toBe(FOLK_TUNING.company);
  });

  it('sends everyone home on a restart', () => {
    const { folk } = cityAt(-88, 74, -88, 200);
    folk.update(1);
    folk.reset();
    expect(folk.present).toEqual([]);
    expect(folk.bodies.some((b) => b.character.root.visible)).toBe(false);
  });
});
