/** The pixels of a picture file, as they are to go up: `flip` puts the bottom row first, as WebGL counts. */
export function unpack(file: Blob, flip: boolean): Promise<ImageBitmap> {
  return createImageBitmap(file, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(flip && { imageOrientation: 'flipY' }) });
}
