// The smaller copies of a picture that a far surface is drawn from. A graphics card makes them itself for plain pictures,
// but not for packed ones.

/** One level: RGBA texels, whose alpha nobody reads. */
export interface Level { readonly width: number; readonly height: number; readonly rgba: Uint8Array | Uint8ClampedArray }

/** Light (0..65535) for each of the 256 values a colour is stored in, and back again from 4096ths of full light. */
const LIGHT = Uint16Array.from({ length: 256 }, (_, v) => {
  const c = v / 255;
  return Math.round(65535 * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
});
const STORED = Uint8Array.from({ length: 4097 }, (_, i) => {
  const c = i / 4096;
  return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
});

/** `full` and every half size after it, down to one texel. Colours are averaged as light, as the card would. */
export function withMips(full: Level, colour: boolean): Level[] {
  const levels = [full];
  for (let last = full; last.width > 1 || last.height > 1; levels.push(last)) last = halved(last, colour);
  return levels;
}

function halved({ width, height, rgba }: Level, colour: boolean): Level {
  const [w, h] = [Math.max(1, width >> 1), Math.max(1, height >> 1)];
  const out = new Uint8Array(w * h * 4);
  // A side that is already one texel long is read twice in its place.
  const [right, below] = [width > 1 ? 4 : 0, height > 1 ? width * 4 : 0];
  for (let y = 0, to = 0; y < h; y++) {
    for (let x = 0; x < w; x++, to += 4) {
      const from = ((height > 1 ? y * 2 : 0) * width + (width > 1 ? x * 2 : 0)) * 4;
      for (let c = 0; c < 3; c++) {
        const [a, b, d, e] = [rgba[from + c], rgba[from + right + c], rgba[from + below + c], rgba[from + right + below + c]];
        out[to + c] = colour ? STORED[(LIGHT[a] + LIGHT[b] + LIGHT[d] + LIGHT[e] + 32) >> 6] : (a + b + d + e + 2) >> 2;
      }
      out[to + 3] = 255;
    }
  }
  return { width: w, height: h, rgba: out };
}
