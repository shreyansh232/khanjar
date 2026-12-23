// Finds the few boxes near a point or along a line without walking the whole world: colliders are filed by the
// ground cells they cover. Queries reuse one result list, so read it before asking again.
import type { Collider } from './collision';

/** Edge of a ground cell, m. */
const CELL = 4;
/** Packs a cell's two indices into one key; the world is far smaller than this many cells across. */
const SPAN = 65536;
const HALF = SPAN / 2;

export interface Entry {
  readonly collider: Collider;
  /** When it was added: overlapping boxes push a body out in this order. */
  readonly order: number;
  /** The query that last returned it: a box spanning several cells is listed once per query. */
  seen: number;
}

export class ColliderGrid {
  private readonly cells = new Map<number, Entry[]>();
  private readonly found: Collider[] = [];
  private readonly entries: Entry[] = [];
  private query = 0;
  private added = 0;

  add(collider: Collider): void {
    const entry: Entry = { collider, order: ++this.added, seen: 0 };
    this.eachCell(collider, (key) => {
      const cell = this.cells.get(key);
      if (cell) cell.push(entry);
      else this.cells.set(key, [entry]);
    });
  }

  remove(collider: Collider): void {
    this.eachCell(collider, (key) => {
      const cell = this.cells.get(key);
      const at = cell?.findIndex((e) => e.collider === collider) ?? -1;
      if (at >= 0) cell!.splice(at, 1);
    });
  }

  /** Colliders filed in the cells within `radius` of (x, z): everything that can touch that square, and some more. */
  around(x: number, z: number, radius: number): readonly Collider[] {
    this.begin();
    this.collectAround(x, z, radius);
    return this.results();
  }

  /** The entries `around` would find that were added later than `after`, oldest first. */
  orderedAround(x: number, z: number, radius: number, after: number): readonly Entry[] {
    this.begin();
    this.collectAround(x, z, radius);
    let kept = 0;
    for (const e of this.entries) if (e.order > after) this.entries[kept++] = e;
    this.entries.length = kept;
    return this.entries.sort((a, b) => a.order - b.order);
  }

  /** Colliders filed in the cells the ground line from (ax, az) to (bx, bz) crosses. */
  along(ax: number, az: number, bx: number, bz: number): readonly Collider[] {
    this.begin();
    let i = cellOf(ax);
    let k = cellOf(az);
    const endI = cellOf(bx);
    const endK = cellOf(bz);
    const dx = bx - ax;
    const dz = bz - az;
    // Share of the line covered when the next cell border is crossed in x and in z, and per whole cell.
    const perX = dx === 0 ? Infinity : CELL / Math.abs(dx);
    const perZ = dz === 0 ? Infinity : CELL / Math.abs(dz);
    let nextX = dx === 0 ? Infinity : ((dx > 0 ? i + 1 : i) * CELL - ax) / dx;
    let nextZ = dz === 0 ? Infinity : ((dz > 0 ? k + 1 : k) * CELL - az) / dz;
    this.collect(i, k);
    for (let left = Math.abs(endI - i) + Math.abs(endK - k); left > 0; left--) {
      if (nextX < nextZ) { i += Math.sign(dx); nextX += perX; } else { k += Math.sign(dz); nextZ += perZ; }
      this.collect(i, k);
    }
    return this.results();
  }

  private begin(): void {
    this.entries.length = 0;
    this.query++;
  }

  private results(): readonly Collider[] {
    this.found.length = 0;
    for (const e of this.entries) this.found.push(e.collider);
    return this.found;
  }

  private collectAround(x: number, z: number, radius: number): void {
    const x1 = cellOf(x + radius);
    const z1 = cellOf(z + radius);
    for (let i = cellOf(x - radius); i <= x1; i++) for (let k = cellOf(z - radius); k <= z1; k++) this.collect(i, k);
  }

  private collect(i: number, k: number): void {
    const cell = this.cells.get(keyOf(i, k));
    if (!cell) return;
    for (const entry of cell) {
      if (entry.seen === this.query) continue;
      entry.seen = this.query;
      this.entries.push(entry);
    }
  }

  private eachCell({ box }: Collider, visit: (key: number) => void): void {
    for (let i = cellOf(box.min.x); i <= cellOf(box.max.x); i++) {
      for (let k = cellOf(box.min.z); k <= cellOf(box.max.z); k++) visit(keyOf(i, k));
    }
  }
}

function cellOf(v: number): number {
  return Math.floor(v / CELL);
}

function keyOf(i: number, k: number): number {
  return (i + HALF) * SPAN + (k + HALF);
}
