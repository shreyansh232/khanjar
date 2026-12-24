import { BufferAttribute, BufferGeometry, Float16BufferAttribute } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CollisionWorld } from '../core/collision';
import type { Plot } from './agra/fading';
import { Batcher, NoBatch, type Merged } from './batch';
import { cutTown, type Remainder } from './cutTown';
import { pack, packPlot, packRest, unpack, unpackPlot, unpackRest } from './parcel';
import { addRoofs } from './roofs';
import { addStalls } from './stalls';
import { addStreetLife } from './streetlife';

/** As a worker would send it: what is lent can no longer be read by the sender. */
function sent<T, P>(what: T, packing: (what: T, lent: ArrayBuffer[]) => P): P {
  const lent: ArrayBuffer[] = [];
  const parcel = packing(what, lent);
  return structuredClone(parcel, { transfer: lent });
}
const posted = (shape: BufferGeometry): BufferGeometry => unpack(sent(shape, pack));

describe('a parcel', () => {
  const shape = (): BufferGeometry => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 2, 0, 0, 0, 4, 0]), 3));
    g.setAttribute('normal', new BufferAttribute(new Int8Array([0, 0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0]), 4, true));
    g.setAttribute('color', new Float16BufferAttribute(new Uint16Array([15360, 0, 0, 15360, 15360, 0, 0, 15360, 15360, 0, 0, 15360]), 4));
    return g.setIndex(new BufferAttribute(new Uint32Array([0, 1, 2]), 1));
  };

  it('comes out as it went in, half floats and small whole numbers included', () => {
    const got = posted(shape());
    for (const [name, sent] of Object.entries(shape().attributes)) {
      const a = got.getAttribute(name) as BufferAttribute;
      expect([a.array, a.itemSize, a.normalized, a.constructor], name).toEqual([sent.array, sent.itemSize, sent.normalized, sent.constructor]);
    }
    expect(got.index!.array).toEqual(new Uint32Array([0, 1, 2]));
  });

  it('knows its size without going through its corners again', () => {
    const [got, whole] = [posted(shape()), shape()];
    whole.computeBoundingBox();
    whole.computeBoundingSphere();
    expect(got.boundingBox).toEqual(whole.boundingBox);
    expect(got.boundingSphere).toEqual(whole.boundingSphere);
  });

  it('is handed over, not copied', () => {
    const sent = shape();
    const { array } = sent.getAttribute('position');
    posted(sent);
    expect(array.length).toBe(0);
  });
});

describe('the bazaar', () => {
  it('is as solid when nothing of it is drawn', () => {
    const solids = (batch: Batcher): unknown[] => {
      const world = new CollisionWorld();
      addRoofs(batch, world);
      addStalls(batch, world);
      addStreetLife(batch, world);
      return world.colliders.map(({ box: { min, max }, tag }) => [tag, ...min, ...max]);
    };
    expect(solids(new NoBatch())).toEqual(solids(new Batcher()));
  });
});

/** All bits of a list in two numbers of 32 bits (FNV-1a, forward and back). */
function sum({ buffer, byteOffset, byteLength }: ArrayBufferView): string {
  const bytes = new Uint8Array(buffer, byteOffset, byteLength);
  let [there, back] = [0x811c9dc5, 0x811c9dc5];
  for (let i = 0, k = byteLength - 1; k >= 0; i++, k--) {
    there = Math.imul(there ^ bytes[i], 0x01000193);
    back = Math.imul(back ^ bytes[k], 0x01000193);
  }
  return `${byteLength} ${there} ${back}`;
}

/** Every number of a shape, in few letters. */
function print(what: string, shape: BufferGeometry | null | undefined): string {
  if (!shape) return `${what}: none`;
  return `${what}: ${[...Object.entries(shape.attributes), ['index', shape.index!] as const].map(([list, { array }]) => `${list} ${sum(array)}`).join(' ')}`;
}

const all = (what: string, list: readonly Merged[]): string[] => list.map(({ key, shape }) => print(`${what} ${key}`, shape));

const ofPlot = ({ at, from, near, plain, far }: Plot): string[] => [[...at, ...from].join(' '), ...all('near', near), ...plain.map((shape) => print('plain', shape)), ...far.map((shape) => print('far', shape))];

const ofRest = ({ merged, painted, plants }: Remainder): string[] => [...all('rest', merged), print('painted', painted), JSON.stringify(plants)];

describe('the parts of the town', () => {
  // Each shape is summed up as it comes and let go: both towns whole would take 1.4 GB.
  it.each(['city', 'bazaar', 'beyond'] as const)('has the same %s to the last bit whether a worker cuts it or the page', async (part) => {
    const here: string[] = [];
    here.push(...ofRest(cutTown(part, (plot) => here.push(...ofPlot(plot)))));
    vi.resetModules(); // a worker starts with modules of its own
    const worker = await import('./cutTown');
    const there: string[] = [];
    const rest = worker.cutTown(part, (plot) => there.push(...ofPlot(unpackPlot(sent(plot, packPlot)))));
    there.push(...ofRest(unpackRest(sent(rest, packRest))));
    expect(there).toEqual(here);
    expect(there.length).toBeGreaterThan(part === 'beyond' ? 2 : 500);
  });
});
