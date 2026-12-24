// Has the drawn scenery read by a worker: hands it a few pieces at a time and enters what comes back into the grid, so
// that a frame pays for neither the triangles nor more than a moment of the entering.
import type { Collider } from '../core/collision';
import { startWorker } from '../core/worker';
import type { CollidersToKnow, PieceToRead } from './lens.worker';
import type { LensCells, Patch, Progress } from './lensCells';
import { type Piece, shapeOf } from './scenery';

/** So many triangles are kept waiting at the worker: enough that it never idles, few enough that what is nearest still comes first. */
const AHEAD = 60_000;
/** It gets one message a frame at most, with so many pieces and about so many bytes of their numbers. */
const PIECES = 16;
const BYTES = 300_000;

export class LensReader {
  private readonly worker: Worker | null;
  /** What the worker has or has answered, message by message, the one being entered first. */
  private readonly asked: Piece[][] = [];
  private readonly answers: Patch[] = [];
  private done: Progress = { block: 0, cell: 0, triangle: 0 };

  /** `failed` is told which pieces were still to come when the worker broke down, or could not start. */
  constructor(colliders: readonly Collider[], failed: (unread: readonly Piece[]) => void) {
    this.worker = startWorker(() => new Worker(new URL('./lens.worker.ts', import.meta.url), { type: 'module' }), (why) => {
      console.warn('scenery is read without a worker:', why);
      failed(this.asked.flat());
    });
    if (!this.worker) return;
    this.worker.onmessage = ({ data }: MessageEvent<Patch>): void => { this.answers.push(data); };
    const boxes = Float64Array.from(colliders.flatMap(({ box: { min, max } }) => [min.x, min.y, min.z, max.x, max.y, max.z]));
    this.worker.postMessage({ boxes } satisfies CollidersToKnow, [boxes.buffer]);
  }

  /** The pieces still being read or entered. */
  get pending(): readonly Piece[] { return this.asked.flat(); }

  /** Once a frame: enters what has been read into `cells`, for about `ms`, and has more read, as `next` names it. */
  tick(next: () => Piece | null, cells: LensCells, ms: number): void {
    this.enter(cells, ms);
    if (this.pending.reduce((sum, piece) => sum + piece.triangles, 0) < AHEAD) this.ask(next);
  }

  /** Sends copies: what is drawn stays where it is. */
  private ask(next: () => Piece | null): void {
    const pieces: Piece[] = [];
    const request: PieceToRead[] = [];
    const copies: ArrayBuffer[] = [];
    for (let bytes = 0; pieces.length < PIECES && bytes < BYTES;) {
      const piece = next();
      if (!piece) break;
      const shape = shapeOf(piece);
      const [positions, index] = [shape.positions.slice(), shape.index?.slice() ?? null];
      pieces.push(piece);
      request.push({ shape: { ...shape, positions, index }, triangles: piece.triangles, first: piece.first });
      copies.push(positions.buffer);
      if (index) copies.push(index.buffer as ArrayBuffer);
      bytes += positions.byteLength + (index?.byteLength ?? 0);
    }
    if (!pieces.length) return;
    this.asked.push(pieces);
    this.worker?.postMessage(request, copies);
  }

  private enter(cells: LensCells, ms: number): void {
    const end = performance.now() + ms;
    while (this.answers.length && performance.now() < end) {
      if (cells.enter(this.answers[0], this.done)) continue;
      this.answers.shift();
      this.asked.shift();
      this.done = { block: 0, cell: 0, triangle: 0 };
    }
  }
}
