// Turns picture files into what the graphics card takes, off the main thread, where a large one would cost several
// frames: plain pixels, or blocks a quarter their size (bc7.ts), which also need their smaller copies made here.
import { packBC7 } from './bc7';
import { withMips } from './mips';
import { unpack } from './unpack';

export interface PictureJob {
  readonly id: number;
  readonly file: Blob;
  /** Bottom row first, as WebGL counts. */
  readonly flip: boolean;
  /** Pack it, as a colour or as plain numbers. */
  readonly pack?: 'colour' | 'numbers';
}
/** A packed picture: itself and every half size after it. */
export type Blocks = { readonly width: number; readonly height: number; readonly data: Uint8Array }[];
export type PictureDone =
  | { readonly id: number; readonly bitmap: ImageBitmap }
  | { readonly id: number; readonly blocks: Blocks }
  | { readonly id: number; readonly failed: string };

const page = self as unknown as { onmessage: (e: MessageEvent<PictureJob>) => void; postMessage(done: PictureDone, give?: Transferable[]): void };

page.onmessage = async ({ data: { id, file, flip, pack } }) => {
  try {
    const bitmap = await unpack(file, flip);
    if (!pack || !canvasIsExact()) return page.postMessage({ id, bitmap }, [bitmap]);
    const blocks = withMips(texelsOf(bitmap), pack === 'colour')
      .map(({ width, height, rgba }) => ({ width, height, data: packBC7(rgba, width, height) }));
    bitmap.close();
    page.postMessage({ id, blocks }, blocks.map(({ data }) => data.buffer));
  } catch (err) {
    page.postMessage({ id, failed: String(err) });
  }
};

function texelsOf(bitmap: ImageBitmap): { width: number; height: number; rgba: Uint8ClampedArray } {
  const { width, height } = bitmap;
  const pen = penFor(width, height);
  pen.drawImage(bitmap, 0, 0);
  return { width, height, rgba: pen.getImageData(0, 0, width, height).data };
}

function penFor(width: number, height: number): OffscreenCanvasRenderingContext2D {
  const pen = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  if (!pen) throw new Error('no canvas to read a picture with');
  return pen;
}

let exact: boolean | undefined;

/** Private windows of some browsers add noise to whatever is read back from a canvas; pictures then go up unpacked. */
function canvasIsExact(): boolean {
  if (exact !== undefined) return exact;
  const pen = penFor(16, 16);
  const drawn = new ImageData(16, 16);
  for (let i = 0; i < drawn.data.length; i++) drawn.data[i] = i % 4 === 3 ? 255 : (i * 7) % 256;
  pen.putImageData(drawn, 0, 0);
  const read = pen.getImageData(0, 0, 16, 16).data;
  return (exact = read.every((v, i) => v === drawn.data[i]));
}
