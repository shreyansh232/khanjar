// Shared vocabulary of the city round the old bazaar. Compass here is the true one, the one the sun, the story and
// the river agree on: +Z is north, -Z south, +X WEST and -X EAST (see docs/MAP_PLAN.md, "Which way is north").
import type { BuildingSpec, BuildingStyle, Vec2 } from '../layout';

/** Footprint on the ground: lower and upper corner. */
export type Rect = readonly [x0: number, z0: number, x1: number, z1: number];

export type Side = 'n' | 'e' | 's' | 'w';
export const SIDES: readonly Side[] = ['n', 'e', 's', 'w'];

export interface Dir {
  readonly x: number;
  readonly z: number;
}
/** Outward normal of each side of a building. */
export const OUTWARD: Record<Side, Dir> = { n: { x: 0, z: 1 }, e: { x: -1, z: 0 }, s: { x: 0, z: -1 }, w: { x: 1, z: 0 } };

/** What stands on a roof terrace. */
export type Topping = 'bare' | 'room' | 'storey' | 'kiosk' | 'loft' | 'awning';

/** A house of the new quarters: a solid mass like the bazaar's, with the sides that carry shops named. */
export interface House extends BuildingSpec {
  readonly shops: readonly Side[];
  readonly topping: Topping;
  /** Sides whose front the district's own builder makes (a sarai's cells, a gate's flank); left plain here. */
  readonly own: readonly Side[];
  /** Wings of one building name it, and share its colours. */
  readonly family?: string;
}

export interface HouseOptions {
  /** Sides with shopfronts, e.g. 'ne'; every other open side is a dwelling front. */
  shops?: string;
  topping?: Topping;
  own?: string;
  family?: string;
}

export function house(id: string, [x0, z0, x1, z1]: Rect, h: number, style: BuildingStyle, opts: HouseOptions = {}): House {
  return {
    id, x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h, style,
    shops: [...(opts.shops ?? '')] as Side[], topping: opts.topping ?? 'bare', own: [...(opts.own ?? '')] as Side[], family: opts.family,
  };
}

export function footprint(b: BuildingSpec): Rect {
  return [b.x - b.w / 2, b.z - b.d / 2, b.x + b.w / 2, b.z + b.d / 2];
}

/** A courtyard house: four wings round an open court, entered through a passage in one of them. */
export interface Haveli {
  readonly id: string;
  readonly rect: Rect;
  readonly court: Rect;
  /** Roof heights of the north, east, south and west wings. */
  readonly heights: readonly [number, number, number, number];
  readonly gate: Side;
  /** Centre of the passage along its side (world x or z). */
  readonly gateAt: number;
  readonly style: BuildingStyle;
  readonly toppings: readonly [Topping, Topping, Topping, Topping];
}

/** People standing about in one place: a ring of talkers, or a line of workers facing one way. */
export interface Gathering {
  readonly at: Vec2;
  readonly count: number;
  /** Of the ring; in a line, half the room each takes. */
  readonly radius: number;
  /** A line of people who all look this way (0 = +z, a quarter turn = +x), at a stall or the river, instead of a ring. */
  readonly facing?: number;
  /** Height of the floor they stand on, about. */
  readonly level?: number;
}

/** A watchman's beat: `level` is the floor he walks on; most carry a talwar and nothing more. */
export interface Round {
  readonly points: readonly Vec2[];
  readonly level: number;
  readonly who?: 'regular' | 'brute' | 'agile';
}

/** Everything the game needs to know about one quarter of the city. Built geometry comes from its `build` in registry.ts. */
export interface District {
  readonly id: string;
  /** Name for the map and the story. */
  readonly name: string;
  readonly area: Rect;
  readonly houses: readonly House[];
  readonly havelis: readonly Haveli[];
  /** Ways people walk, both directions. */
  readonly paths: readonly (readonly Vec2[])[];
  readonly gatherings: readonly Gathering[];
  readonly rounds: readonly Round[];
}

/** How people use a place: where they walk, where they stand about, where guards go round. */
export type Life = Pick<District, 'paths' | 'gatherings' | 'rounds'>;
