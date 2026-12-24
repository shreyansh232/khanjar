// Packs opaque pictures into BC7, the form in which a graphics card reads a texture straight from memory at a quarter
// of its plain size. Two of the format's block kinds are enough for stone, cloth and relief:
//   mode 6, one line through colour space with sixteen steps, for blocks whose channels change together;
//   mode 5, one channel on its own and a line through the other two with four steps each, for relief, whose slopes
//   and roughness have nothing to do with one another.
// Layouts: https://learn.microsoft.com/windows/win32/direct3d11/bc7-format-mode-reference

/** Bytes for one block of 4 x 4 texels. */
export const BLOCK_BYTES = 16;
const WEIGHTS2 = [0, 21, 43, 64];
const WEIGHTS4 = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64];
/** Above this summed squared distance from its one line (per block), a block is tried with a channel of its own as well. */
const LOOSE = 16 * 6;

/** The block being packed: its texels channel by channel, and the candidates for its indices. */
const texel = [new Float64Array(16), new Float64Array(16), new Float64Array(16)];
const steps = new Uint8Array(16);
const lineSteps = new Uint8Array(16);
const soloSteps = new Uint8Array(16);
const along = new Float64Array(16);
/** Endpoints of the line in use, low then high, for each channel. */
const low = new Float64Array(3);
const high = new Float64Array(3);

/** Packs `width` x `height` RGBA texels (alpha is ignored) into BC7 blocks. */
export function packBC7(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number): Uint8Array {
  const [across, down] = [Math.ceil(width / 4), Math.ceil(height / 4)];
  const out = new Uint8Array(across * down * BLOCK_BYTES);
  const words = new Uint32Array(out.buffer);
  for (let by = 0, at = 0; by < down; by++) {
    for (let bx = 0; bx < across; bx++, at += 4) {
      takeBlock(rgba, width, height, bx * 4, by * 4);
      packBlock(words, at);
    }
  }
  return out;
}

/** Copies one block, repeating the last texels of a picture smaller than it. */
function takeBlock(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number, x0: number, y0: number): void {
  const [r, g, b] = texel;
  for (let y = 0, i = 0; y < 4; y++) {
    const row = Math.min(y0 + y, height - 1) * width;
    for (let x = 0; x < 4; x++, i++) {
      const at = (row + Math.min(x0 + x, width - 1)) * 4;
      r[i] = rgba[at];
      g[i] = rgba[at + 1];
      b[i] = rgba[at + 2];
    }
  }
}

function packBlock(words: Uint32Array, at: number): void {
  const [r, g, b] = texel;
  let [mr, mg, mb] = [0, 0, 0];
  for (let i = 0; i < 16; i++) { mr += r[i]; mg += g[i]; mb += b[i]; }
  mr /= 16; mg /= 16; mb /= 16;
  let [rr, gg, bb, rg, rb, gb] = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 16; i++) {
    const [x, y, z] = [r[i] - mr, g[i] - mg, b[i] - mb];
    rr += x * x; gg += y * y; bb += z * z;
    rg += x * y; rb += x * z; gb += y * z;
  }
  // The direction the block varies in most, by repeated multiplication from its busiest channel.
  let [vr, vg, vb] = rr >= gg && rr >= bb ? [rr, rg, rb] : gg >= bb ? [rg, gg, gb] : [rb, gb, bb];
  for (let i = 0; i < 4; i++) {
    const [x, y, z] = [rr * vr + rg * vg + rb * vb, rg * vr + gg * vg + gb * vb, rb * vr + gb * vg + bb * vb];
    const most = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) || 1;
    vr = x / most; vg = y / most; vb = z / most;
  }
  const length = Math.hypot(vr, vg, vb) || 1;
  vr /= length; vg /= length; vb /= length;
  const onLine = vr * (rr * vr + rg * vg + rb * vb) + vg * (rg * vr + gg * vg + gb * vb) + vb * (rb * vr + gb * vg + bb * vb);
  const offLine = rr + gg + bb - onLine;

  const solo = offLine > LOOSE ? bestSolo(rr, gg, bb, rg, rb, gb) : -1;
  if (solo >= 0 && soloCost < offLine) packSolo(words, at, solo, [mr, mg, mb]);
  else packLine(words, at, [mr, mg, mb], [vr, vg, vb]);
}

let soloCost = 0;

/** Which channel to take out so that the other two lie closest to a line; sets `soloCost` to about what is left over. */
function bestSolo(rr: number, gg: number, bb: number, rg: number, rb: number, gb: number): number {
  const left = [strayFromLine(gg, bb, gb), strayFromLine(rr, bb, rb), strayFromLine(rr, gg, rg)];
  const own = [rr, gg, bb];
  let best = 0;
  soloCost = Infinity;
  for (let c = 0; c < 3; c++) {
    // Four steps leave about a fortieth of a spread behind, on the line and in the channel of its own alike.
    const cost = left[c] + (rr + gg + bb - left[c]) * 0.03 + own[c] * 0.01;
    if (cost < soloCost) { soloCost = cost; best = c; }
  }
  return best;
}

/** The smaller spread of two channels: what no line through them can follow. */
function strayFromLine(xx: number, yy: number, xy: number): number {
  const half = (xx + yy) / 2;
  return half - Math.sqrt(Math.max(0, half * half - (xx * yy - xy * xy)));
}

type Triple = [number, number, number];

/** Mode 6. */
function packLine(words: Uint32Array, at: number, mean: Triple, axis: Triple): void {
  const [r, g, b] = texel;
  let [from, to] = [Infinity, -Infinity];
  for (let i = 0; i < 16; i++) {
    const t = (r[i] - mean[0]) * axis[0] + (g[i] - mean[1]) * axis[1] + (b[i] - mean[2]) * axis[2];
    along[i] = t;
    if (t < from) from = t;
    if (t > to) to = t;
  }
  for (let c = 0; c < 3; c++) {
    low[c] = mean[c] + axis[c] * from;
    high[c] = mean[c] + axis[c] * to;
  }
  const scale = to > from ? 15 / (to - from) : 0;
  for (let i = 0; i < 16; i++) steps[i] = Math.round((along[i] - from) * scale);
  refit(steps, WEIGHTS4, 0, 3);
  // Each end carries seven bits a channel and one more that all channels share.
  const p0 = sharedBit(low);
  const p1 = sharedBit(high);
  nearestSteps();
  let [e0, e1, q0, q1] = [low, high, p0, p1];
  if (steps[0] > 7) { // the first index is stored without its top bit
    [e0, e1, q0, q1] = [high, low, p1, p0];
    for (let i = 0; i < 16; i++) steps[i] = 15 - steps[i];
  }
  begin(words, at);
  put(1 << 6, 7);
  for (let c = 0; c < 3; c++) { put((e0[c] - q0) / 2, 7); put((e1[c] - q1) / 2, 7); }
  put(127, 7); put(127, 7);
  put(q0, 1); put(q1, 1);
  put(steps[0], 3);
  for (let i = 1; i < 16; i++) put(steps[i], 4);
}

/** Rounds an end to values that share their last bit, and says which bit that is. */
function sharedBit(end: Float64Array): number {
  let best = 0;
  let least = Infinity;
  for (let p = 0; p < 2; p++) {
    let miss = 0;
    for (let c = 0; c < 3; c++) miss += (snap(end[c], p) - end[c]) ** 2;
    if (miss < least) { least = miss; best = p; }
  }
  for (let c = 0; c < 3; c++) end[c] = snap(end[c], best);
  return best;
}

function snap(v: number, p: number): number {
  return Math.min(127, Math.max(0, Math.round((v - p) / 2))) * 2 + p;
}

/** Each texel's nearest of the sixteen steps between the ends as they were rounded. */
function nearestSteps(): void {
  const [r, g, b] = texel;
  const [dr, dg, db] = [high[0] - low[0], high[1] - low[1], high[2] - low[2]];
  const square = dr * dr + dg * dg + db * db;
  const scale = square ? 15 / square : 0;
  for (let i = 0; i < 16; i++) {
    const t = ((r[i] - low[0]) * dr + (g[i] - low[1]) * dg + (b[i] - low[2]) * db) * scale;
    steps[i] = t <= 0 ? 0 : t >= 15 ? 15 : Math.round(t);
  }
}

/** Moves the ends (channels `first` to `last`) to where they serve the chosen steps best: least squares on two unknowns. */
function refit(index: Uint8Array, weights: readonly number[], first: number, last: number): void {
  let [aa, ab, bb] = [0, 0, 0];
  for (let i = 0; i < 16; i++) {
    const t = weights[index[i]] / 64;
    aa += (1 - t) * (1 - t); ab += t * (1 - t); bb += t * t;
  }
  const det = aa * bb - ab * ab;
  if (det < 1e-6) return;
  for (let c = first; c < last; c++) {
    let [ax, bx] = [0, 0];
    for (let i = 0; i < 16; i++) {
      const t = weights[index[i]] / 64;
      ax += (1 - t) * texel[c][i]; bx += t * texel[c][i];
    }
    low[c] = Math.min(255, Math.max(0, (ax * bb - bx * ab) / det));
    high[c] = Math.min(255, Math.max(0, (bx * aa - ax * ab) / det));
  }
}

/** Mode 5, with channel `solo` stored where alpha usually goes. */
function packSolo(words: Uint32Array, at: number, solo: number, mean: Triple): void {
  const others = [0, 1, 2].filter((c) => c !== solo);
  const [u, v] = [texel[others[0]], texel[others[1]]];
  let [uu, vv, uv] = [0, 0, 0];
  for (let i = 0; i < 16; i++) {
    const [x, y] = [u[i] - mean[others[0]], v[i] - mean[others[1]]];
    uu += x * x; vv += y * y; uv += x * y;
  }
  const turn = 0.5 * Math.atan2(2 * uv, uu - vv);
  fitFour(others, [Math.cos(turn), Math.sin(turn)], mean, lineSteps);
  for (const c of others) { low[c] = snap7(low[c]); high[c] = snap7(high[c]); }
  chooseFour(others, lineSteps);
  fitFour([solo], [1], mean, soloSteps);
  low[solo] = Math.round(low[solo]); high[solo] = Math.round(high[solo]);
  chooseFour([solo], soloSteps);

  const lineTurned = lineSteps[0] > 1;
  const soloTurned = soloSteps[0] > 1;
  if (lineTurned) for (let i = 0; i < 16; i++) lineSteps[i] = 3 - lineSteps[i];
  if (soloTurned) for (let i = 0; i < 16; i++) soloSteps[i] = 3 - soloSteps[i];
  begin(words, at);
  put(1 << 5, 6);
  put(solo + 1, 2); // which channel changed places with alpha
  for (let c = 0; c < 3; c++) {
    // The solo channel's place on the line holds alpha, which is full everywhere.
    const [a, z] = c === solo ? [255, 255] : lineTurned ? [high[c], low[c]] : [low[c], high[c]];
    put(a >> 1, 7); put(z >> 1, 7);
  }
  const [a, z] = soloTurned ? [high[solo], low[solo]] : [low[solo], high[solo]];
  put(a, 8); put(z, 8);
  put(lineSteps[0], 1);
  for (let i = 1; i < 16; i++) put(lineSteps[i], 2);
  put(soloSteps[0], 1);
  for (let i = 1; i < 16; i++) put(soloSteps[i], 2);
}

/** Seven bits, with the top one repeated below them, as the card will read them back. */
function snap7(v: number): number {
  const seven = Math.min(127, Math.max(0, Math.round((v * 127) / 255)));
  return (seven << 1) | (seven >> 6);
}

/** Ends and four steps for `channels` along `axis`. */
function fitFour(channels: readonly number[], axis: readonly number[], mean: Triple, index: Uint8Array): void {
  let [from, to] = [Infinity, -Infinity];
  for (let i = 0; i < 16; i++) {
    let t = 0;
    for (let k = 0; k < channels.length; k++) t += (texel[channels[k]][i] - mean[channels[k]]) * axis[k];
    along[i] = t;
    if (t < from) from = t;
    if (t > to) to = t;
  }
  const scale = to > from ? 3 / (to - from) : 0;
  for (let i = 0; i < 16; i++) index[i] = Math.round((along[i] - from) * scale);
  for (let k = 0; k < channels.length; k++) {
    low[channels[k]] = mean[channels[k]] + axis[k] * from;
    high[channels[k]] = mean[channels[k]] + axis[k] * to;
  }
  for (const c of channels) refit(index, WEIGHTS2, c, c + 1);
}

/** Each texel's nearest of four steps between the ends as they were rounded. */
function chooseFour(channels: readonly number[], index: Uint8Array): void {
  let square = 0;
  for (const c of channels) square += (high[c] - low[c]) ** 2;
  const scale = square ? 3 / square : 0;
  for (let i = 0; i < 16; i++) {
    let t = 0;
    for (const c of channels) t += (texel[c][i] - low[c]) * (high[c] - low[c]);
    t *= scale;
    index[i] = t <= 0 ? 0 : t >= 3 ? 3 : Math.round(t);
  }
}

// The block is written from its lowest bit up.
let into: Uint32Array;
let word = 0;
let bit = 0;

function begin(words: Uint32Array, at: number): void {
  into = words;
  word = at;
  bit = 0;
}

function put(value: number, bits: number): void {
  into[word] |= value << bit;
  bit += bits;
  if (bit < 32) return;
  bit -= 32;
  word++;
  if (bit > 0) into[word] |= value >>> (bits - bit);
}
