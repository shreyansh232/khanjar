// Textures that can be used before their files have come. Each starts as one flat colour; when its picture arrives it
// is made ready by a worker (picture.worker.ts) and handed to the graphics card, one a frame, so no frame waits for it.
// Materials hold on to the same Texture all along and never notice.
import {
  LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBA_BPTC_Format, RGBAFormat, SRGBColorSpace, Texture, UnsignedByteType, type Material, type WebGLRenderer,
} from 'three';
import { prepare, type Prepared } from './decode';
import { nextFrame } from './frames';
import { fetchFile, NEED, reorder } from './line';

export interface PictureLook {
  /** Colour, stored for the eye; otherwise plain numbers (normals, roughness, slopes). */
  readonly srgb?: boolean;
  readonly repeat?: boolean;
  /** Kept packed on the graphics card, a quarter as large, where the card can read it. For opaque pictures only. */
  readonly packed?: boolean;
  readonly anisotropy?: number;
  /** The file's top row comes first, as in GLB files; otherwise the bottom row. */
  readonly topRowFirst?: boolean;
  /** What it shows until the file has come: red, green, blue, 0..255. */
  readonly standIn?: readonly [number, number, number];
  /** See line.ts. */
  readonly need?: number;
}

interface Picture {
  readonly path: string;
  readonly look: PictureLook;
  /** The texture and its copies: one image, laid at different scales. */
  readonly copies: Texture[];
  need: number;
  /** Settles once it is on the graphics card, or known not to come; rejects only if the game cannot open without it. */
  hung: Promise<void>;
  settled: boolean;
}

const pictures = new Map<string, Picture>();
const byTexture = new WeakMap<Texture, Picture>();
/** Decoded pictures waiting for a frame to go up in. */
const queue: { readonly made: Picture; readonly go: (gl: WebGLRenderer) => void }[] = [];
let renderer: WebGLRenderer | null = null;
let calling = false;

/** The texture for the file `path` under assets/, usable at once. Asking twice gives the same texture. */
export function picture(path: string, look: PictureLook = {}): Texture {
  const known = pictures.get(path);
  if (known) return known.copies[0];
  const texture = blank(look);
  const made: Picture = { path, look, copies: [texture], need: look.need ?? NEED.unknown, hung: Promise.resolve(), settled: false };
  made.hung = bring(made).finally(() => { made.settled = true; });
  made.hung.catch(() => undefined); // whoever waits for it hears of it; nobody may be waiting yet
  pictures.set(path, made);
  byTexture.set(texture, made);
  return texture;
}

/** The same picture laid at another scale. */
export function laidAt(texture: Texture, repeat: number): Texture {
  const made = pictureOf(texture);
  const copy = texture.clone();
  copy.repeat.setScalar(repeat);
  made.copies.push(copy);
  byTexture.set(copy, made);
  return copy;
}

/** Textures a material reads through uniforms of its own, where nobody else can see them. */
const extras = new WeakMap<Material, readonly Texture[]>();

export function alsoDraws(material: Material, textures: readonly Texture[]): void {
  extras.set(material, textures);
}

/** Every texture `material` reads. */
export function texturesOf(material: Material): Texture[] {
  return [...Object.values(material).filter((v): v is Texture => v instanceof Texture), ...(extras.get(material) ?? [])];
}

/** Resolves once the real picture of `texture` is on the graphics card. */
export function arrived(texture: Texture): Promise<void> {
  return pictureOf(texture).hung;
}

/** Resolves once every picture needed within `need` is up. */
export async function hungWithin(need: number): Promise<void> {
  await Promise.all([...pictures.values()].filter((p) => p.need <= need).map((p) => p.hung));
}

/** Whether every picture needed within `need` is up, or known not to come. */
export function areHung(need: number): boolean {
  return [...pictures.values()].every((p) => p.settled || p.need > need);
}

/** Fetches what is still to come in the order of `need`, which answers for each texture how soon it is wanted. */
export function rankPictures(need: ReadonlyMap<Texture, number>): void {
  const byPath = new Map<string, number>();
  for (const [texture, soon] of need) {
    const made = byTexture.get(texture);
    if (!made || made.need === NEED.opening) continue;
    made.need = Math.min(byPath.get(made.path) ?? Infinity, soon);
    byPath.set(made.path, made.need);
  }
  reorder((path) => byPath.get(path));
}

/** From now on pictures go up through `gl` as they come. */
export function hangWith(gl: WebGLRenderer): void {
  renderer = gl;
  void callUp();
}

function pictureOf(texture: Texture): Picture {
  const made = byTexture.get(texture);
  if (!made) throw new Error('not a texture from picture()');
  return made;
}

function blank({ srgb, repeat, anisotropy = 4, standIn = [128, 128, 128] }: PictureLook): Texture {
  const texture = new Texture(new ImageData(new Uint8ClampedArray([...standIn, 255]), 1, 1));
  if (repeat) texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = anisotropy;
  texture.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  texture.format = RGBAFormat;
  texture.type = UnsignedByteType;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.flipY = false; // the worker has already put the rows in order
  texture.needsUpdate = true;
  return texture;
}

async function bring(made: Picture): Promise<void> {
  try {
    const file = new Blob([await fetchFile(made.path, made.need)]);
    const prepared = await prepare(file, !made.look.topRowFirst, packing(made.look));
    const gl = await new Promise<WebGLRenderer>((go) => {
      queue.push({ made, go });
      void callUp();
    });
    hang(gl, made, prepared);
  } catch (err) {
    if (made.need === NEED.opening) throw err;
    console.warn('a picture did not come:', err); // its flat colour stays: a plain wall, not a hole
  }
}

/** Lets pictures up one a frame, soonest needed first. */
async function callUp(): Promise<void> {
  if (calling || !renderer) return;
  calling = true;
  while (queue.length) {
    await nextFrame();
    const soonest = queue.reduce((best, { made }, i) => (made.need < queue[best].made.need ? i : best), 0);
    queue.splice(soonest, 1)[0].go(renderer);
  }
  calling = false;
}

/** As what a picture is packed, if the card reads packed ones. */
function packing({ packed, srgb }: PictureLook): 'colour' | 'numbers' | undefined {
  if (!packed || !renderer?.extensions.has('EXT_texture_compression_bptc')) return undefined;
  return srgb ? 'colour' : 'numbers';
}

/** Puts the real image into the texture and all its copies, which share it, and sends it up now. */
function hang(gl: WebGLRenderer, { copies }: Picture, prepared: Prepared): void {
  for (const copy of copies) copy.dispose(); // the card's one-pixel texture cannot grow
  if ('bitmap' in prepared) {
    copies[0].image = prepared.bitmap;
  } else {
    const [{ width, height }] = prepared.blocks;
    copies[0].image = { width, height };
    for (const copy of copies) Object.assign(copy, { isCompressedTexture: true, format: RGBA_BPTC_Format, mipmaps: prepared.blocks, generateMipmaps: false });
  }
  for (const copy of copies) copy.needsUpdate = true;
  for (const copy of copies) gl.initTexture(copy);
  if ('bitmap' in prepared) prepared.bitmap.close();
  else for (const copy of copies) copy.mipmaps = [];
}
