// World actions on E: lift a key, unlock a door, take the ledger. Each is an `Interaction` with a prompt,
// a reach and a condition; the nearest available one in reach is offered, and E performs it. Once the
// player has come near an interaction it counts as discovered and gets a marker on the map and in the world.
import type { Input } from '../core/input';

export interface Point3 { x: number; y: number; z: number }

export interface Interaction {
  readonly id: string;
  /** Where it is (a moving person for the key). */
  at(): Point3;
  /** Prompt text beside the E key. */
  readonly label: string;
  /** Metres from `at` within which E works. */
  readonly reach: number;
  /** How far above or below it E still works, m; on the same storey unless it says otherwise. */
  readonly height?: number;
  /** Whether it can be done right now from `from` (key conditions, door state...). */
  available(from: Point3): boolean;
  perform(): void;
  /** Offered only where nothing else is in reach. */
  readonly last?: boolean;
  /** Marker shown only while `available` once the player has been within this many metres. */
  readonly discoverAt?: number;
}

const DEFAULT_DISCOVER = 22;
/** Height difference beyond which something is out of reach (another storey). */
const SAME_LEVEL = 2.2;
/** Puts what is offered last behind anything else in reach. */
const LAST = 100;

export class Interactions {
  private readonly found = new Set<string>();
  private near: Interaction | null = null;

  constructor(private readonly list: readonly Interaction[]) {}

  /** The interaction E would perform now, or null. */
  get prompt(): Interaction | null { return this.near; }

  /** Interactions the player has come near and that can still be done, for markers. */
  discovered(from: Point3): Interaction[] {
    return this.list.filter((i) => this.found.has(i.id) && i.available(from));
  }

  /** Looks for what is in reach this frame and performs it on E (consuming the press). Returns what was done. */
  update(from: Point3, input: Input | null, active: boolean): Interaction | null {
    this.near = null;
    if (!active) return null;
    let best = Infinity;
    for (const i of this.list) {
      const at = i.at();
      const d = Math.hypot(at.x - from.x, at.z - from.z);
      if (Math.abs(at.y - from.y) > (i.height ?? SAME_LEVEL)) continue;
      if (d <= (i.discoverAt ?? DEFAULT_DISCOVER)) this.found.add(i.id);
      const rank = i.last ? d + LAST : d;
      if (d <= i.reach && rank < best && i.available(from)) {
        best = rank;
        this.near = i;
      }
    }
    if (!this.near || !input?.wasPressed('KeyE')) return null;
    input.consume('KeyE');
    this.near.perform();
    return this.near;
  }

  reset(): void {
    this.found.clear();
    this.near = null;
  }
}
