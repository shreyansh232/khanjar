// The triangles of a piece of scenery as plain numbers, for the game and for the worker that reads them (lens.worker.ts).

/** Triangles as plain numbers, which a worker can be sent: where each corner is before `matrix` puts it in the world. */
export interface Shape {
  readonly positions: Float32Array;
  /** A corner's first number, and how many numbers on the next one is. */
  readonly offset: number;
  readonly stride: number;
  readonly index: Uint16Array | Uint32Array | null;
  readonly matrix: readonly number[];
}

/** Writes the corners of `triangle` into `out`, nine numbers, world space. */
export function readCorners({ positions, offset, stride, index, matrix: m }: Shape, triangle: number, out: Float64Array): void {
  for (let v = 0; v < 3; v++) {
    const corner = triangle * 3 + v;
    const at = offset + stride * (index ? index[corner] : corner);
    const x = positions[at];
    const y = positions[at + 1];
    const z = positions[at + 2];
    out[v * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
    out[v * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
    out[v * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  }
}
