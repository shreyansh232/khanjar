import { Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { PlayerAction } from '../core/types';
import { Interactions } from './interactions';
import { Ward, type WardDeps } from './ward';

/** Beside the heap in the magazine's south-west corner, and well away from any straw. */
const BY_STRAW = [-118.5, 0, 14.1] as const;
const OPEN_FLOOR = [-116, 0, 20] as const;

function man(x: number, z: number) {
  const stationed: boolean[] = [];
  return {
    alive: true, aware: false, state: 'patrol', inSight: false, hasKey: false, position: new Vector3(x, 0, z), limp: null as unknown,
    stand: () => undefined, station: (there: boolean) => { stationed.push(there); }, stationed,
  };
}

function dead(x: number, z: number) {
  const hips = new Vector3(x, 0.2, z);
  return { ...man(x, z), alive: false, limp: { hips, shoulders: hips.clone().setX(x + 0.5), hold: () => undefined } };
}

function ward(at: readonly [number, number, number], guards: ReturnType<typeof man>[]) {
  let action: PlayerAction | null = null;
  const pressed = new Set<string>();
  const player = {
    position: new Vector3(...at), mode: 'ground', yaw: 0, character: { root: { visible: true } },
    perform: (next: PlayerAction) => { action = next; player.mode = 'action'; return true; },
  };
  const input = { wasPressed: (c: string) => pressed.has(c), consume: (c: string) => pressed.delete(c), moveAxes: () => ({ forward: 0, strafe: 0 }) };
  const made = new Ward({
    ctx: { scene: new Scene(), input }, player, guards, magazine: [man(-117, 22)], well: [man(-96, -10), man(-93, -10)],
    done: new Set(), toast: () => undefined, carrying: () => false, hidden: () => undefined,
  } as unknown as WardDeps);
  const offered = () => {
    const interactions = new Interactions(made.interactions);
    interactions.update(player.position, null, true);
    return interactions.prompt;
  };
  /** A frame of whatever move he is making, then the ward's own. */
  const step = (dt: number) => {
    action?.update(dt);
    made.update(dt, 'title', false);
  };
  return { made, offered, step, player, pressed };
}

describe('the straw and a dead man', () => {
  it('offers the straw when nothing else is to hand', () => {
    expect(ward(BY_STRAW, []).offered()?.label).toBe('Get into the hay');
  });

  it('puts a dead man lying to hand before the straw while nobody is after him', () => {
    // He fell two metres off, farther than the middle of the heap.
    expect(ward(BY_STRAW, [dead(-116.4, 14.3)]).offered()?.label).toBe('Take up the body');
  });

  it('puts the straw first with somebody after him', () => {
    for (const state of ['alert', 'search']) {
      const hunter = { ...man(-100, 0), aware: state === 'alert', state };
      expect(ward(BY_STRAW, [dead(-117.5, 14.1), hunter]).offered()?.label).toBe('Get into the hay');
    }
  });

  it('still lets him take up a body away from any straw, hunted or not', () => {
    const hunter = { ...man(-100, 0), aware: true, state: 'alert' };
    expect(ward(OPEN_FLOOR, [dead(-115, 20), hunter]).offered()?.label).toBe('Take up the body');
  });

  it('offers to take a man who stands where Arman got in, where a whistle from the straw draws him', () => {
    const walker = man(-114, 15.3);
    const { made, offered, step, player } = ward(BY_STRAW, [walker]);
    offered()!.perform();
    for (let i = 0; i < 30; i++) step(1 / 30);
    expect(made.prompt).toBe('Get out');
    walker.position.set(player.position.x + 1.9, 0, 14.6);
    step(1 / 30);
    expect(made.prompt).toBe('Get out');
    // Where he got in, short of it by as far as a man stops from a noise.
    walker.position.set(BY_STRAW[0] + 1.3, 0, BY_STRAW[2]);
    step(1 / 30);
    expect(made.prompt).toBe('Take him');
  });

  it('takes a body put into the straw out of the world, until the attempt begins again', () => {
    const body = dead(-117.6, 14.1);
    const { made, offered, step, pressed } = ward(BY_STRAW, [body]);
    offered()!.perform();
    for (let i = 0; i < 40; i++) step(1 / 30);
    expect(made.prompt).toBe('Put him in the hay');
    pressed.add('KeyE');
    step(1 / 30);
    expect(body.stationed).toEqual([false]);
    made.reset();
    expect(body.stationed).toEqual([false, true]);
  });
});
