// Works out bounced light away from the main thread: colliders and lamps in, encoded volume out.
import { Box3, Vector3 } from 'three';
import { BounceGrid, gridAround, type GridSpec } from './bounceGrid';

export interface BounceRequest {
  /** Six numbers a box: min x, y, z, max x, y, z. */
  readonly boxes: Float32Array;
  /** Six numbers a lamp: x, y, z, r, g, b. */
  readonly lamps: Float32Array;
  readonly sun: readonly [number, number, number];
}

export interface BounceVolume {
  readonly spec: GridSpec;
  readonly data: Uint8Array<ArrayBuffer>;
  /** Value of a full byte, before squaring. */
  readonly scale: number;
}

self.onmessage = ({ data }: MessageEvent<BounceRequest>): void => {
  const boxes = sixes(data.boxes, (a) => new Box3(new Vector3(a[0], a[1], a[2]), new Vector3(a[3], a[4], a[5])));
  const grid = new BounceGrid(gridAround(boxes), boxes);
  grid.addSun(new Vector3(...data.sun));
  for (const lamp of sixes(data.lamps, (a) => ({ at: new Vector3(a[0], a[1], a[2]), color: [a[3], a[4], a[5]] as const }))) grid.addGlow(lamp);
  grid.spread();
  const volume: BounceVolume = { spec: grid.spec, ...grid.encode() };
  self.postMessage(volume, { transfer: [volume.data.buffer] });
};

function sixes<T>(values: Float32Array, make: (six: Float32Array) => T): T[] {
  return Array.from({ length: values.length / 6 }, (_, i) => make(values.subarray(i * 6, i * 6 + 6)));
}
