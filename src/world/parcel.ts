// Shapes on their way from a worker to the page. Their numbers change hands instead of being copied, however many there are.
import { Box3, BufferAttribute, BufferGeometry, Float16BufferAttribute, Sphere, Vector3, type TypedArray } from 'three';
import type { Plot } from './agra/fading';
import type { Merged } from './batch';
import type { Remainder } from './cutTown';

interface Numbers {
  readonly name: string;
  readonly array: TypedArray;
  readonly size: number;
  readonly normalized: boolean;
  readonly half: boolean;
}

export interface Parcel {
  readonly attributes: readonly Numbers[];
  readonly index: Uint16Array | Uint32Array;
  /** Six numbers of its box and four of its sphere, so that nobody has to go through its corners again. */
  readonly bounds: readonly number[];
}

/** `lent` gathers what changes hands: pass it on as the list of things to transfer. */
export function pack(shape: BufferGeometry, lent: ArrayBuffer[]): Parcel {
  shape.computeBoundingBox();
  shape.computeBoundingSphere();
  const attributes = Object.entries(shape.attributes).map(([name, a]): Numbers => {
    const { array, itemSize: size, normalized } = a as BufferAttribute;
    return { name, array, size, normalized, half: a instanceof Float16BufferAttribute };
  });
  const index = shape.index!.array as Uint16Array | Uint32Array;
  for (const { buffer } of [...attributes.map((a) => a.array), index]) lent.push(buffer as ArrayBuffer);
  const [{ min, max }, { center, radius }] = [shape.boundingBox!, shape.boundingSphere!];
  return { attributes, index, bounds: [...min, ...max, ...center, radius] };
}

export function unpack({ attributes, index, bounds }: Parcel): BufferGeometry {
  const shape = new BufferGeometry();
  for (const { name, array, size, normalized, half } of attributes) shape.setAttribute(name, half ? new Float16BufferAttribute(array as Uint16Array, size) : new BufferAttribute(array, size, normalized));
  shape.setIndex(new BufferAttribute(index, 1));
  const at = (i: number): Vector3 => new Vector3(bounds[i], bounds[i + 1], bounds[i + 2]);
  shape.boundingBox = new Box3(at(0), at(3));
  shape.boundingSphere = new Sphere(at(6), bounds[9]);
  return shape;
}

type Sent<T> = T extends BufferGeometry ? Parcel : T extends Vector3 ? readonly [number, number, number] : T extends object ? { readonly [K in keyof T]: Sent<T[K]> } : T;
export type PlotParcel = Sent<Plot>;
export type RestParcel = Sent<Remainder>;

const packAll = (list: readonly Merged[], lent: ArrayBuffer[]): Sent<Merged>[] => list.map(({ key, shape }) => ({ key, shape: pack(shape, lent) }));
const unpackAll = (list: readonly Sent<Merged>[]): Merged[] => list.map(({ key, shape }) => ({ key, shape: unpack(shape) }));

export const packPlot = ({ at, from, near, plain, far }: Plot, lent: ArrayBuffer[]): PlotParcel => ({
  at: at.toArray(), from, near: packAll(near, lent), plain: plain.map((shape) => shape && pack(shape, lent)), far: far.map((shape) => pack(shape, lent)),
});

export const unpackPlot = ({ at, from, near, plain, far }: PlotParcel): Plot => ({
  at: new Vector3(...at), from, near: unpackAll(near), plain: plain.map((shape) => shape && unpack(shape)), far: far.map(unpack),
});

export const packRest = ({ merged, plants, painted }: Remainder, lent: ArrayBuffer[]): RestParcel => ({ merged: packAll(merged, lent), plants, painted: painted && pack(painted, lent) });

export const unpackRest = ({ merged, plants, painted }: RestParcel): Remainder => ({ merged: unpackAll(merged), plants, painted: painted && unpack(painted) });
