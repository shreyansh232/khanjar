// Light that has already hit something once: a coarse grid of the world in which sunlit surfaces and lamps glow and
// the glow spreads through open air, stopped by walls. Pure arithmetic on boxes, so it runs in a worker and under test.

/** Three's vectors and boxes fit these, but the worker does without three: it would have to fetch and read all of it. */
export interface Point {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface Box {
  readonly min: Point;
  readonly max: Point;
}

export interface GridSpec {
  readonly min: readonly [number, number, number];
  /** Number of cells along x, y and z, and their size in metres. */
  readonly cells: readonly [number, number, number];
  readonly size: readonly [number, number, number];
}

export interface GlowSource {
  readonly at: Point;
  /** Linear RGB. */
  readonly color: readonly [number, number, number];
}

/** Height (m) the grid covers: the tallest rampart. */
const HEIGHT = 18;
/** Most cells one storey-metre may hold before the grid is made coarser across the ground. */
const MAX_FLOOR_CELLS = 26_000;

/** A grid over everything `boxes` cover, coarser the more ground there is. */
export function gridAround(boxes: Iterable<Box>, margin = 4): GridSpec {
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { min, max } of boxes) {
    x0 = Math.min(x0, min.x);
    x1 = Math.max(x1, max.x);
    z0 = Math.min(z0, min.z);
    z1 = Math.max(z1, max.z);
  }
  const width = x1 - x0 + margin * 2;
  const depth = z1 - z0 + margin * 2;
  const size = Math.max(1, Math.sqrt((width * depth) / MAX_FLOOR_CELLS));
  return { min: [x0 - margin, 0, z0 - margin], cells: [Math.ceil(width / size), HEIGHT, Math.ceil(depth / size)], size: [size, 1, size] };
}

/** Colour a sunlit stone or earth surface throws back. */
const SUNLIT: readonly [number, number, number] = [1.92, 1.25, 0.77];
/** Share of the glow a cell keeps after each spread, and the share a blocked side reflects. */
const SPREAD = 0.965;
const REFLECT = 0.55;
const SWEEPS = 5;

export class BounceGrid {
  readonly solid: Uint8Array;
  readonly light: Float32Array;
  /** Bit 0, 1, 2: the way to the next cell along x, y, z is walled off. */
  private readonly walls: Uint8Array;
  private readonly nx: number;
  private readonly ny: number;
  private readonly nz: number;

  constructor(readonly spec: GridSpec, boxes: Iterable<Box>) {
    [this.nx, this.ny, this.nz] = spec.cells;
    const count = this.nx * this.ny * this.nz;
    this.solid = new Uint8Array(count);
    this.walls = new Uint8Array(count);
    this.light = new Float32Array(count * 3);
    for (const box of boxes) this.block(box);
  }

  index(x: number, y: number, z: number): number {
    return x + this.nx * (z + this.nz * y);
  }

  private toCells(p: Point): number[] {
    const { min, size } = this.spec;
    return [(p.x - min[0]) / size[0], (p.y - min[1]) / size[1], (p.z - min[2]) / size[2]];
  }

  private block(box: Box): void {
    const lo = this.toCells(box.min);
    const hi = this.toCells(box.max);
    const n = [this.nx, this.ny, this.nz];
    // Cells whose centre lies in the box on each axis, and steps between centres that the box cuts.
    const last = hi.map((b, i) => Math.min(n[i] - 1, Math.floor(b - 0.5)));
    const inside = lo.map((a, i) => [Math.max(0, Math.ceil(a - 0.5)), last[i]]);
    const cut = lo.map((a, i) => [Math.max(0, Math.floor(a - 0.5)), last[i]]);
    this.fill(inside[0], inside[1], inside[2], (i) => { this.solid[i] = 1; });
    this.fill(cut[0], inside[1], inside[2], (i) => { this.walls[i] |= 1; });
    this.fill(inside[0], cut[1], inside[2], (i) => { this.walls[i] |= 2; });
    this.fill(inside[0], inside[1], cut[2], (i) => { this.walls[i] |= 4; });
  }

  private fill(rx: number[], ry: number[], rz: number[], visit: (i: number) => void): void {
    for (let y = ry[0]; y <= ry[1]; y++) {
      for (let z = rz[0]; z <= rz[1]; z++) for (let x = rx[0]; x <= rx[1]; x++) visit(this.index(x, y, z));
    }
  }

  /** Whether the straight way from a cell toward `dir` leaves the grid without meeting a wall. */
  sees(x: number, y: number, z: number, dir: Point): boolean {
    const { size } = this.spec;
    const step = [Math.sign(dir.x), Math.sign(dir.y), Math.sign(dir.z)];
    const delta = [Math.abs(size[0] / dir.x), Math.abs(size[1] / dir.y), Math.abs(size[2] / dir.z)];
    const next = delta.map((d) => d / 2);
    const at = [x, y, z];
    const stride = [1, this.nx * this.nz, this.nx];
    for (;;) {
      const axis = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2;
      const i = this.index(at[0], at[1], at[2]);
      at[axis] += step[axis];
      if (at[axis] < 0 || at[axis] >= this.spec.cells[axis]) return true;
      if (this.walls[step[axis] > 0 ? i : i - stride[axis]] & (1 << axis)) return false;
      next[axis] += delta[axis];
    }
  }

  /** Sets every surface the sun reaches glowing. */
  addSun(dir: Point): void {
    for (let y = 0; y < this.ny; y++) {
      for (let z = 0; z < this.nz; z++) {
        for (let x = 0; x < this.nx; x++) {
          const i = this.index(x, y, z);
          if (this.solid[i]) continue;
          const lit = this.surfaceFacing(x, y, z, i, dir);
          if (lit > 0 && this.sees(x, y, z, dir)) for (let c = 0; c < 3; c++) this.light[i * 3 + c] += SUNLIT[c] * lit;
        }
      }
    }
  }

  /** How squarely the surfaces touching a cell (floor and four sides) face `dir`. */
  private surfaceFacing(x: number, y: number, z: number, i: number, dir: Point): number {
    let facing = 0;
    if (y === 0 || this.walls[i - this.nx * this.nz] & 2) facing += dir.y;
    if (dir.x > 0 ? x > 0 && this.walls[i - 1] & 1 : this.walls[i] & 1) facing += Math.abs(dir.x);
    if (dir.z > 0 ? z > 0 && this.walls[i - this.nx] & 4 : this.walls[i] & 4) facing += Math.abs(dir.z);
    return facing;
  }

  addGlow({ at, color }: GlowSource): void {
    const [x, y, z] = this.toCells(at).map(Math.floor);
    if (x < 0 || y < 0 || z < 0 || x >= this.nx || y >= this.ny || z >= this.nz) return;
    const i = this.index(x, y, z);
    for (let c = 0; c < 3; c++) this.light[i * 3 + c] += color[c];
  }

  /** Lets the glow settle: each cell becomes its own source plus the average of its neighbours. */
  spread(): void {
    const source = this.light.slice();
    const last = this.solid.length - 1;
    for (let sweep = 0; sweep < SWEEPS * 2; sweep++) {
      for (let n = 0; n <= last; n++) this.relax(sweep % 2 ? last - n : n, source);
    }
    this.fillWalls();
  }

  private relax(i: number, source: Float32Array): void {
    if (this.solid[i]) return;
    const layer = this.nx * this.nz;
    const x = i % this.nx;
    const z = Math.floor(i / this.nx) % this.nz;
    const y = Math.floor(i / layer);
    const w = this.walls;
    const open = [
      x + 1 < this.nx && !(w[i] & 1) ? i + 1 : -1, x > 0 && !(w[i - 1] & 1) ? i - 1 : -1,
      y + 1 < this.ny && !(w[i] & 2) ? i + layer : -1, y > 0 && !(w[i - layer] & 2) ? i - layer : -1,
      z + 1 < this.nz && !(w[i] & 4) ? i + this.nx : -1, z > 0 && !(w[i - this.nx] & 4) ? i - this.nx : -1,
    ];
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (const j of open) sum += j >= 0 ? this.light[j * 3 + c] : this.light[i * 3 + c] * REFLECT;
      this.light[i * 3 + c] = source[i * 3 + c] * 0.25 + (sum / 6) * SPREAD;
    }
  }

  /** Cells inside walls borrow their open neighbours' light, so blending between cells never drags in black. */
  private fillWalls(): void {
    const steps = [1, -1, this.nx, -this.nx, this.nx * this.nz, -this.nx * this.nz];
    for (let i = 0; i < this.solid.length; i++) {
      if (!this.solid[i]) continue;
      const near = steps.map((s) => i + s).filter((j) => j >= 0 && j < this.solid.length && !this.solid[j]);
      for (let c = 0; c < 3; c++) this.light[i * 3 + c] = near.reduce((sum, j) => sum + this.light[j * 3 + c], 0) / (near.length || 1);
    }
  }

  /** RGBA bytes holding the square root of each value over the returned scale; alpha marks open cells. */
  encode(): { data: Uint8Array<ArrayBuffer>; scale: number } {
    let scale = 1e-3;
    for (const v of this.light) if (v > scale) scale = v;
    const data = new Uint8Array(this.solid.length * 4);
    for (let i = 0; i < this.solid.length; i++) {
      for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.round(Math.sqrt(this.light[i * 3 + c] / scale) * 255);
      data[i * 4 + 3] = this.solid[i] ? 0 : 255;
    }
    return { data, scale };
  }
}
