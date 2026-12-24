// Everything that is put together from pieces and never moves again: the old bazaar with the fort, the city round them,
// and what lies beyond that nobody reaches. Neither page nor pictures are needed for it, so workers do it (town.worker.ts).
import type { BufferGeometry } from 'three';
import { CollisionWorld } from '../core/collision';
import { FadingBatcher, type Plot } from './agra/fading';
import { farShore } from './agra/farShore';
import { farLand } from './agra/fields';
import { agraKit } from './agra/registry';
import type { Rest } from './batch';
import { addBuildings } from './buildings';
import { addFort } from './fort';
import { addGround } from './ground';
import { addRoofs } from './roofs';
import { addSafehouse } from './safehouse';
import { addStalls } from './stalls';
import { addStreetLife } from './streetlife';

export type Part = 'bazaar' | 'city' | 'beyond';

/** What is not cut into plots; `painted` is all that is only seen from across the river, in one shape that looks as its materials would. */
export interface Remainder extends Rest {
  readonly painted?: BufferGeometry;
}

/** Hands over each plot as soon as it is cut, and returns the rest. */
export function cutTown(part: Part, hand: (plot: Plot) => void): Remainder {
  if (part === 'beyond') return { merged: farLand(), plants: [], painted: farShore() };
  const batch = new FadingBatcher();
  if (part === 'city') agraKit().draw(batch);
  else drawBazaar(batch);
  for (const plot of batch.cutPlots()) hand(plot);
  return batch.rest();
}

function drawBazaar(batch: FadingBatcher): void {
  const nowhere = new CollisionWorld(); // the page adds what is solid itself (build.ts)
  addGround(batch);
  addBuildings(batch);
  addRoofs(batch, nowhere);
  addSafehouse(batch);
  addStalls(batch, nowhere);
  addStreetLife(batch, nowhere);
  addFort(batch);
}
