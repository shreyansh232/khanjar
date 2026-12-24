import { describe, expect, it } from 'vitest';
import { BLOCK_BYTES, packBC7 } from './bc7';
import { withMips } from './mips';

const WEIGHTS2 = [0, 21, 43, 64];
const WEIGHTS4 = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64];

/** One block read back as a graphics card does it (modes 5 and 6), after Microsoft's published pseudo-code. */
function unpack(block: Uint8Array): { mode: number; texels: number[][] } {
  let bits = block.reduceRight((all, byte) => (all << 8n) | BigInt(byte), 0n);
  const get = (count: number): number => {
    const value = Number(bits & ((1n << BigInt(count)) - 1n));
    bits >>= BigInt(count);
    return value;
  };
  let mode = 0;
  while (!get(1)) mode++;
  const ends: [number[], number[]] = [[], []];
  const between = (c: number, weight: number): number => ((64 - weight) * ends[0][c] + weight * ends[1][c] + 32) >> 6;
  if (mode === 6) {
    for (let c = 0; c < 4; c++) for (const end of ends) end[c] = get(7) << 1;
    for (const end of ends) { const shared = get(1); for (let c = 0; c < 4; c++) end[c] |= shared; }
    return { mode, texels: Array.from({ length: 16 }, (_, i) => { const w = WEIGHTS4[get(i ? 4 : 3)]; return [0, 1, 2, 3].map((c) => between(c, w)); }) };
  }
  expect(mode).toBe(5);
  const turned = get(2);
  for (let c = 0; c < 3; c++) for (const end of ends) { const v = get(7); end[c] = (v << 1) | (v >> 6); }
  for (const end of ends) end[3] = get(8);
  const steps = (): number[] => Array.from({ length: 16 }, (_, i) => WEIGHTS2[get(i ? 2 : 1)]);
  const [line, solo] = [steps(), steps()];
  const texels = line.map((w, i) => {
    const t = [between(0, w), between(1, w), between(2, w), between(3, solo[i])];
    if (turned) [t[turned - 1], t[3]] = [t[3], t[turned - 1]];
    return t;
  });
  return { mode, texels };
}

function blockOf(texel: (x: number, y: number) => [number, number, number]): Uint8Array {
  return Uint8Array.from(Array.from({ length: 16 }, (_, i) => [...texel(i % 4, i >> 2), 255]).flat());
}

/** The largest difference in any channel between a block and what comes back. */
function worst(rgba: Uint8Array): { mode: number; off: number } {
  const { mode, texels } = unpack(packBC7(rgba, 4, 4));
  return { mode, off: Math.max(...texels.flatMap((t, i) => t.map((v, c) => Math.abs(v - rgba[i * 4 + c])))) };
}

describe('packBC7', () => {
  it('keeps one flat colour to within a step, and stays opaque', () => {
    for (const colour of [[0, 0, 0], [255, 255, 255], [128, 128, 200], [17, 90, 201]] as [number, number, number][]) {
      expect(worst(blockOf(() => colour)).off).toBeLessThanOrEqual(1);
    }
  });

  it('follows a slope of one colour closely, whichever way it runs', () => {
    const rising = worst(blockOf((x, y) => [100 + x * 10 + y * 4, 80 + x * 8 + y * 3.2, 60 + x * 6 + y * 2.4]));
    const falling = worst(blockOf((x, y) => [180 - x * 10 - y * 4, 150 - x * 8 - y * 3.2, 120 - x * 6 - y * 2.4]));
    expect(rising.mode).toBe(6);
    expect(Math.max(rising.off, falling.off)).toBeLessThanOrEqual(3);
  });

  it('gives a channel that goes its own way its own steps, whichever it is and wherever it starts', () => {
    for (let solo = 0; solo < 3; solo++) {
      for (const start of [0, 1]) {
        const block = blockOf((x, y) => {
          const t: [number, number, number] = [60 + x * 40, 60 + x * 40, 60 + x * 40];
          t[solo] = (y + start) % 2 ? 210 : 40;
          return t;
        });
        const { mode, off } = worst(block);
        expect(mode).toBe(5);
        expect(off).toBeLessThanOrEqual(3);
      }
    }
  });

  it('packs pictures whose sides are no multiple of four', () => {
    const packed = packBC7(new Uint8Array(6 * 5 * 4).fill(90), 6, 5);
    expect(packed.length).toBe(4 * BLOCK_BYTES);
    expect(unpack(packed.subarray(3 * BLOCK_BYTES)).texels.every((t) => Math.abs(t[0] - 90) <= 1)).toBe(true);
  });
});

describe('withMips', () => {
  const checks = { width: 4, height: 2, rgba: Uint8Array.from([0, 255, 0, 255, 255, 0, 255, 0].flatMap((v) => [v, v, v, 255])) };

  it('goes down to one texel', () => {
    expect(withMips(checks, false).map(({ width, height }) => [width, height])).toEqual([[4, 2], [2, 1], [1, 1]]);
  });

  it('averages numbers as numbers and colours as light', () => {
    expect(withMips(checks, false)[2].rgba[0]).toBe(128);
    expect(withMips(checks, true)[2].rgba[0]).toBe(188);
  });
});
