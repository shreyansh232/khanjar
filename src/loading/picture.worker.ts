// Turns picture files into pixels off the main thread, where a large one would cost several frames.
import { unpack } from './unpack';

export interface PictureJob { readonly id: number; readonly file: Blob; readonly flip: boolean }
export type PictureDone = { readonly id: number; readonly bitmap: ImageBitmap } | { readonly id: number; readonly failed: string };

const page = self as unknown as { onmessage: (e: MessageEvent<PictureJob>) => void; postMessage(done: PictureDone, give?: Transferable[]): void };

page.onmessage = async ({ data: { id, file, flip } }) => {
  try {
    const bitmap = await unpack(file, flip);
    page.postMessage({ id, bitmap }, [bitmap]);
  } catch (err) {
    page.postMessage({ id, failed: String(err) });
  }
};
