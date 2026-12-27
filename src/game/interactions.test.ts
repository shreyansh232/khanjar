import { describe, expect, it } from 'vitest';
import type { Input } from '../core/input';
import { type Interaction, Interactions } from './interactions';

function input(pressed: boolean): Input & { consumed: string[] } {
  const consumed: string[] = [];
  return { wasPressed: (c: string) => pressed && c === 'KeyE', consume: (c: string) => consumed.push(c), consumed } as unknown as Input & { consumed: string[] };
}

function door(over: Partial<Interaction> = {}): Interaction & { done: number } {
  const o = { done: 0 };
  return Object.assign(o, {
    id: 'door', at: () => ({ x: 10, y: 0, z: 0 }), label: 'Open', reach: 2, available: () => true,
    perform: () => { o.done++; }, ...over,
  });
}
const near = { x: 9, y: 0, z: 0 };

describe('Interactions', () => {
  it('offers what is in reach and performs it on E, consuming the press', () => {
    const d = door();
    const i = new Interactions([d]);
    const e = input(true);
    expect(i.update(near, e, true)).toBe(d);
    expect(d.done).toBe(1);
    expect(e.consumed).toEqual(['KeyE']);
  });

  it('offers but does not perform without a press', () => {
    const d = door();
    const i = new Interactions([d]);
    expect(i.update(near, input(false), true)).toBeNull();
    expect(i.prompt).toBe(d);
    expect(d.done).toBe(0);
  });

  it('ignores unavailable, out-of-reach, other-storey and inactive cases', () => {
    const i = new Interactions([door({ available: () => false })]);
    expect(i.update(near, input(true), true)).toBeNull();
    const far = new Interactions([door()]);
    expect(far.update({ x: 0, y: 0, z: 0 }, input(true), true)).toBeNull();
    expect(far.update({ x: 9, y: 6, z: 0 }, input(true), true)).toBeNull();
    expect(far.update(near, input(true), false)).toBeNull();
  });

  it('offers what comes last only where there is nothing else', () => {
    const load = door({ id: 'load', at: () => ({ x: 9, y: 0, z: 0 }), last: true });
    const sacks = door({ id: 'sacks' });
    const i = new Interactions([load, sacks]);
    i.update(near, input(false), true);
    expect(i.prompt).toBe(sacks);
    i.update({ x: 7.5, y: 0, z: 0 }, input(false), true);
    expect(i.prompt).toBe(load);
  });

  it('picks the nearest of two', () => {
    const a = door({ id: 'a', at: () => ({ x: 10.8, y: 0, z: 0 }) });
    const b = door({ id: 'b', at: () => ({ x: 10, y: 0, z: 0 }) });
    const i = new Interactions([a, b]);
    i.update(near, input(false), true);
    expect(i.prompt?.id).toBe('b');
  });

  it('discovers what the player comes near and forgets on reset', () => {
    const d = door();
    const i = new Interactions([d]);
    expect(i.discovered(near)).toEqual([]);
    i.update({ x: 0, y: 0, z: 0 }, input(false), true);
    expect(i.discovered(near)).toEqual([d]);
    i.reset();
    expect(i.discovered(near)).toEqual([]);
  });

  it('stops listing a discovered interaction once it is no longer available', () => {
    let open = true;
    const d = door({ available: () => open });
    const i = new Interactions([d]);
    i.update({ x: 0, y: 0, z: 0 }, input(false), true);
    open = false;
    expect(i.discovered(near)).toEqual([]);
  });
});
