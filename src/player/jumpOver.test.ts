import { Box3, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { VAULT_CLIPS } from '../characters/motion/vaultClips';
import type { ActionStep } from '../core/types';
import { CollisionWorld } from '../core/collision';
import { jumpOver, OVER } from './jumpOver';
import { PARKOUR, vaultLanding } from './parkour';

const DT = 1 / 60;
const north = { x: 0, z: 1 };

/** A thing `height` high and `deep` deep, its near side `near` m ahead of a man at the origin running north. */
function over(height: number, deep = 0.7, { speed = 4.8, lead = 'r' as 'l' | 'r', near = 0.9, stance = null as Vector3 | null } = {}) {
  const world = new CollisionWorld();
  world.add(new Box3(new Vector3(-0.6, 0, near), new Vector3(0.6, height, near + deep)), false, 'goods');
  const landing = vaultLanding(world.colliders, { x: 0, y: 0, z: 0 }, north, 0.35)!;
  const landed = vi.fn();
  const move = jumpOver({ x: 0, y: 0, z: 0 }, landing, speed, { lead, stance }, landed);
  const steps: ActionStep[] = [];
  while (!steps.at(-1)?.done && steps.length < 120) steps.push(move.update(DT));
  return { steps, landing, landed, seconds: steps.length * DT };
}

describe('jumpOver', () => {
  it.each([0.5, 0.75, 1.0, 1.35])('carries him clear over a thing %s m high and puts him down beyond it', (height) => {
    const { steps, landing, landed } = over(height);
    const clip = VAULT_CLIPS[height >= PARKOUR.handFrom ? 'Vault_Hand_R' : 'Vault_R'];
    for (const { position } of steps) {
      if (position!.z > 1.0 && position!.z < 1.5) expect(position!.y + clip.clear).toBeGreaterThan(height - 0.03);
    }
    const last = steps.at(-1)!.position!;
    expect(last.z).toBeCloseTo(landing.z, 5);
    expect(last.y).toBeCloseTo(0, 5);
    expect(landed).toHaveBeenCalledTimes(1);
  });

  it('is up before his leading leg reaches a high thing he runs at', () => {
    // As far out as a runner starts on it; his leading foot goes ahead of him.
    const near = 1.45;
    const { steps } = over(1.3, 0.7, { near });
    const full = 1.3 + OVER.clear - VAULT_CLIPS.Vault_Hand_R.clear;
    const arriving = steps.filter(({ position }) => position!.z > near - OVER.lead && position!.z < near);
    expect(arriving.length).toBeGreaterThan(1);
    for (const { position } of arriving) expect(position!.y).toBeGreaterThan(full - 0.03);
  });

  it('started beside a high thing, is up before he is at it', () => {
    const near = 0.9;
    const { steps } = over(1.3, 0.7, { near });
    const full = 1.3 + OVER.clear - VAULT_CLIPS.Vault_Hand_R.clear;
    // His leading foot goes this far ahead of him.
    const arriving = steps.filter(({ position }) => position!.z > near - 0.45 && position!.z < near);
    expect(arriving.length).toBeGreaterThan(1);
    for (const { position } of arriving) expect(position!.y).toBeGreaterThan(full - 0.03);
  });

  it('takes between half a second and seven tenths, longer over a deeper thing', () => {
    const thin = over(0.6, 0.2).seconds;
    const deep = over(0.6, 1.6).seconds;
    expect(thin).toBeGreaterThanOrEqual(0.5 - DT);
    expect(deep).toBeGreaterThan(thin);
    expect(over(0.6, 1.6, { speed: 3 }).seconds).toBeLessThanOrEqual(0.7 + DT);
  });

  it('shows the leap from its first moment to its last, never backward', () => {
    const times = over(1.1, 1.6).steps.map((step) => step.clipTime!);
    times.forEach((time, i) => expect(time).toBeGreaterThanOrEqual(times[i - 1] ?? 0));
    expect(times.at(-1)).toBeCloseTo(VAULT_CLIPS.Vault_Hand_R.duration, 5);
  });

  it('stands his take-off foot on one spot until he leaves the ground', () => {
    const planted = over(0.6).steps.filter((step) => step.limbs?.share?.footL === 1);
    expect(planted.length).toBeGreaterThan(1);
    for (const step of planted) expect(step.limbs!.footL).toEqual(planted[0].limbs!.footL);
    expect(planted[0].limbs!.footR).toBeUndefined();
  });

  it.each([-0.1, 0.07, 0.3])('pushes off the foot where it stood, %s m ahead of him, without moving it', (ahead) => {
    const stance = new Vector3(0.1, 0.08, ahead);
    const planted = over(0.6, 0.7, { stance }).steps.filter((step) => step.limbs?.share?.footL);
    expect(planted[0].limbs!.share!.footL).toBe(1);
    for (const step of planted) expect(step.limbs!.footL).toEqual(stance);
    // He is off it before it is left so far behind that the leg would drag it.
    expect(planted.at(-1)!.position!.z - ahead).toBeLessThan(0.5);
  });

  it('sets a foot that is still in the air on its spot, without snatching it there', () => {
    const shares = over(0.6).steps.map((step) => step.limbs?.share?.footL ?? 0);
    expect(shares[0]).toBeLessThan(1);
    expect(Math.max(...shares)).toBe(1);
  });

  it('puts a hand flat on a high top, the one on the side of his take-off leg, and none on a low one', () => {
    for (const lead of ['r', 'l'] as const) {
      const [hand, side] = lead === 'r' ? (['handL', 1] as const) : (['handR', -1] as const);
      const held = over(1.1, 0.7, { lead }).steps.filter((step) => step.limbs?.share?.[hand] === 1);
      expect(held.length).toBeGreaterThan(2);
      const at = held[0].limbs![hand]!;
      expect(at.y).toBeCloseTo(1.1 + OVER.wrist, 5);
      expect(at.x * side).toBeGreaterThan(0.2);
      expect(at.z).toBeGreaterThan(0.9);
      expect(held[0].limbs!.palm).toEqual(new Vector3(0, 1, 0));
    }
    expect(over(0.6).steps.every((step) => !step.limbs?.handL && !step.limbs?.handR)).toBe(true);
  });
});
