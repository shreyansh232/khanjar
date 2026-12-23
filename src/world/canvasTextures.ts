// Small procedural textures drawn on a canvas: jali lattice, carpet weave, dust patch.
import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';

function canvas2d(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return [canvas, ctx];
}

function finish(canvas: HTMLCanvasElement, srgb: boolean): Texture {
  const tex = new CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  if (srgb) tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** Pierced-stone lattice: an eight-point star grid. White = stone, transparent = hole. */
export function jaliTexture(): Texture {
  const size = 128;
  const [canvas, ctx] = canvas2d(size);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'destination-out';
  const cell = size / 4;
  for (let gy = 0; gy < 4; gy++) {
    for (let gx = 0; gx < 4; gx++) {
      const cx = gx * cell + cell / 2;
      const cy = gy * cell + cell / 2;
      drawStar(ctx, cx, cy, cell * 0.36, cell * 0.2);
      ctx.beginPath();
      ctx.arc(gx * cell, gy * cell, cell * 0.11, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return finish(canvas, true);
}

function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, outer: number, inner: number): void {
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / 16) * Math.PI * 2;
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

/** Woven rug: border bands and a central medallion field, tinted later by vertex colour. */
export function carpetTexture(): Texture {
  const size = 256;
  const [canvas, ctx] = canvas2d(size);
  const bands = ['#7a1d1d', '#d9b060', '#22305a', '#e8d9b8', '#7a1d1d'];
  bands.forEach((colour, i) => {
    const inset = i * 14;
    ctx.fillStyle = colour;
    ctx.fillRect(inset, inset, size - inset * 2, size - inset * 2);
  });
  ctx.fillStyle = '#9b2a22';
  ctx.fillRect(70, 70, size - 140, size - 140);
  ctx.fillStyle = '#e2c27a';
  ctx.beginPath();
  ctx.moveTo(size / 2, 80);
  ctx.lineTo(size - 80, size / 2);
  ctx.lineTo(size / 2, size - 80);
  ctx.lineTo(80, size / 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1f2b4f';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 22, 0, Math.PI * 2);
  ctx.fill();
  addNoise(ctx, size, 0.12, [0, 1, 2]);
  return finish(canvas, true);
}

/** Soft radial dust blot with ragged edge; alpha only. */
export function dustTexture(): Texture {
  const size = 128;
  const [canvas, ctx] = canvas2d(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  addNoise(ctx, size, 0.5, [3]);
  return finish(canvas, true);
}

/** Multiplies the given RGBA channels by grain in [1 - amount, 1]. */
function addNoise(ctx: CanvasRenderingContext2D, size: number, amount: number, channels: number[]): void {
  const image = ctx.getImageData(0, 0, size, size);
  let seed = 7;
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const n = 1 - amount + (seed / 2147483647) * amount;
    for (const c of channels) image.data[i + c] *= n;
  }
  ctx.putImageData(image, 0, 0);
}

/** One pane of a brass lantern: smoky glass, brightest low down where the wick burns, in a frame with a cusped head. */
export function lanternTexture(): Texture {
  const size = 128;
  const [canvas, ctx] = canvas2d(size);
  ctx.fillStyle = '#120a05';
  ctx.fillRect(0, 0, size, size);
  const light = ctx.createRadialGradient(size / 2, size * 0.62, 2, size / 2, size * 0.58, size * 0.52);
  light.addColorStop(0, '#ffffff');
  light.addColorStop(0.16, '#f3e6d6');
  light.addColorStop(0.45, '#9c8068');
  light.addColorStop(1, '#4a3426');
  ctx.fillStyle = light;
  for (const left of [0.09, 0.53]) {
    const [x, w, top] = [left * size, 0.38 * size, 0.3 * size];
    ctx.beginPath();
    ctx.moveTo(x, size * 0.92);
    ctx.lineTo(x, top);
    ctx.quadraticCurveTo(x + w * 0.1, size * 0.14, x + w / 2, size * 0.08);
    ctx.quadraticCurveTo(x + w * 0.9, size * 0.14, x + w, top);
    ctx.lineTo(x + w, size * 0.92);
    ctx.fill();
  }
  return finish(canvas, true);
}
