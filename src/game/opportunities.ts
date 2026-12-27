// The fort's optional opportunities and ways in, as E-interactions: lift the havildar's key (O1) and use it
// on the postern, unlock the cells (O2) so the prisoners break out and draw the outer ward away, unbar the
// daftar's back door from inside (O3), and take the book from Mukund once he is dead.
import type { Guard } from '../ai/guards';
import type { CollisionWorld, Collider } from '../core/collision';
import { FORT_PLAN } from '../world/fortPlan';
import type { Doors } from './doors';
import { buildEvidence, type Witness } from './evidence';
import { inBox } from './fortRules';
import type { Optional } from './fortRules';
import type { Interaction, Point3 } from './interactions';
import type { Prisoners } from './prisoners';

/** How long the breakout holds the outer ward's guards at the gate, s. */
export const BREAKOUT_SECONDS = 40;
/** Guards on the ground and east of this (the outer ward and the gate pair) answer the breakout. */
const OUTER_WARD_WEST = -100;
const KEY_REACH = 1.7;

export interface Opportunities {
  readonly interactions: Interaction[];
  /** The ids of those taken, in order. */
  readonly performed: readonly string[];
  /** Takes them again (after `reset`): a checkpoint puts back what had been done. */
  replay(ids: readonly string[]): void;
  /** Locks everything again (a restart). */
  reset(): void;
}

export interface OpportunityDeps extends Witness {
  collision: CollisionWorld;
  doors: Doors;
  prisoners: Prisoners;
  guards: readonly Guard[];
  havildar: Guard;
  done: Set<Optional>;
  /** Where Rai Mukund is, his book with him. */
  readonly markAt: () => Point3;
}

export function buildOpportunities(d: OpportunityDeps): Opportunities {
  const { postern, cells, daftar, gate } = FORT_PLAN;
  const removed: Collider[] = [];
  let posternOpen = false;
  let backDoorOpen = false;
  const open = (tag: string): void => {
    removed.push(...d.collision.remove(tag));
    d.doors.open(tag);
  };

  const key: Interaction = {
    id: 'key',
    at: () => d.havildar.position,
    get label() { return d.havildar.alive ? 'Lift the key' : 'Take the key'; },
    reach: KEY_REACH,
    discoverAt: 26,
    available: (from) => {
      if (!d.havildar.hasKey) return false;
      const gap = Math.hypot(d.havildar.position.x - from.x, d.havildar.position.z - from.z);
      if (gap > KEY_REACH) return false;
      // Alive: only unnoticed and from behind. Dead: from the body.
      return !d.havildar.alive || (!d.havildar.aware && d.havildar.isBehind({ x: from.x, z: from.z }));
    },
    perform: () => {
      if (d.havildar.takeKey()) d.done.add('key');
    },
  };

  const posternDoor: Interaction = {
    id: 'postern',
    at: () => ({ x: postern.x, y: 0, z: postern.z }),
    label: 'Unlock the postern',
    reach: 2.8,
    // Known as soon as the key is in hand, wherever the player is.
    discoverAt: 400,
    available: () => d.done.has('key') && !posternOpen,
    perform: () => {
      posternOpen = true;
      open('fort-postern');
    },
  };

  const cellDoor: Interaction = {
    id: 'cells',
    at: () => ({ x: cells.door[0], y: 0, z: cells.door[1] }),
    label: 'Unlock the cells',
    reach: 2.4,
    available: () => !d.prisoners.released,
    perform: () => {
      removed.push(...d.collision.remove('fort-cell-door'));
      d.doors.openCells();
      d.prisoners.release();
      d.done.add('cells');
      for (const g of d.guards) {
        if (g.alive && g.position.y < 1 && g.position.x > OUTER_WARD_WEST) g.lure({ x: gate.x + 3, y: 0, z: gate.z }, BREAKOUT_SECONDS);
      }
    },
  };

  const room = daftar.room;
  const backDoor: Interaction = {
    id: 'backDoor',
    at: () => ({ x: daftar.backDoor[0], y: room[1], z: daftar.backDoor[1] }),
    label: 'Unbar the back door',
    reach: 2.6,
    // From inside the record room only: the beam is on that side.
    available: (from) => !backDoorOpen && inBox({ x: from.x, y: from.y + 0.5, z: from.z }, room),
    perform: () => {
      backDoorOpen = true;
      d.done.add('backDoor');
      open('fort-daftar-back');
    },
  };

  const ledger: Interaction = {
    id: 'ledger',
    at: () => d.markAt(),
    label: 'Take the book',
    reach: 1.8,
    discoverAt: 12,
    available: () => d.markDead() && !d.done.has('ledger'),
    perform: () => {
      d.done.add('ledger');
    },
  };

  /** A marker only: the drain under the south wall is a way in that needs no key. */
  const culvert: Interaction = {
    id: 'drain',
    at: () => ({ x: FORT_PLAN.culvert.from[0], y: 0, z: FORT_PLAN.culvert.from[1] }),
    label: 'The drain',
    reach: 0.01,
    discoverAt: 40,
    available: () => true,
    perform: () => undefined,
  };

  const performed: string[] = [];
  const interactions = [key, posternDoor, culvert, cellDoor, backDoor, ledger, ...buildEvidence(d, d.done)].map((i) => remembering(i, performed));
  return {
    interactions,
    performed,
    replay(ids) {
      for (const id of ids) interactions.find((i) => i.id === id)?.perform();
    },
    reset() {
      performed.length = 0;
      d.collision.restore(removed);
      removed.length = 0;
      posternOpen = false;
      backDoorOpen = false;
    },
  };
}

/** The same interaction, noting its id in `performed` when it is done (labels and state stay live). */
function remembering(interaction: Interaction, performed: string[]): Interaction {
  const { perform } = interaction;
  interaction.perform = () => {
    perform();
    performed.push(interaction.id);
  };
  return interaction;
}
