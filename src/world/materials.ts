// Every material in the world, by name. Stone, plaster, earth, wood, cloth and metal are photographed surfaces
// (surfaces.ts); each takes its colour from the piece that uses it, so one material serves many objects.
import {
  Color, DoubleSide, MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping,
  type Material, type Texture,
} from 'three';
import { carpetTexture, dustTexture, jaliTexture, lanternTexture } from './canvasTextures';
import { surfaceMaterial, type Surface } from './surfaces';
import { waterMaterial } from './water';

export type MaterialKey = keyof typeof SURFACES | 'water' | 'interior' | 'dark' | 'glow' | 'jali' | 'carpet' | 'dust';

/** Pieces that should not cast shadows (flat decals, light sources). */
export const NO_SHADOW: ReadonlySet<MaterialKey> = new Set<MaterialKey>(['dust', 'glow']);

const LIME_OVER_BRICK = { texture: 'brick', tile: 1.15, tint: '#8a4a33', own: 1 } as const;

const SURFACES = {
  /** Dressed blocks: fort, trims, better houses. Weathered courses have lost their face. */
  sandstone: {
    texture: 'ashlar', tile: 2.9, level: 0.76, tint: 0.88, hue: 0.7, macro: 0.6, weather: 1, bump: 2,
    patch: { texture: 'rubble', tile: 2.6, from: 0.66, tint: '#a8745a', own: 0.25 },
  },
  plaster: {
    texture: 'limewash', tile: 2.6, level: 0.86, tint: 0.8, hue: 0.5, macro: 0.5, weather: 1, rough: [0.6, 0.4],
    patch: { ...LIME_OVER_BRICK, from: 0.7 },
  },
  brick: {
    texture: 'brick', tile: 1.15, level: 0.8, hue: 0.8, macro: 0.7, weather: 1,
    patch: { texture: 'limewash', tile: 2.2, from: 0.6, tint: '#c9b394', own: 1 },
  },
  paving: {
    texture: 'slabs', tile: 2.6, level: 0.7, tint: 0.5, hue: 0.7, macro: 0.8, weather: 0.8, dust: 0.75,
    patch: { texture: 'earth', tile: 3, from: 0.63, tint: '#8a6a4c', own: 1 },
  },
  dirt: {
    texture: 'earth', tile: 3.4, level: 0.64, tint: 0.75, hue: 0.75, macro: 0.8,
    patch: { texture: 'gravel', tile: 2.2, from: 0.56, tint: '#8f7354', own: 0.7 },
  },
  tiles: { texture: 'tiles', tile: 1.9, level: 0.75, hue: 0.7, macro: 0.6, weather: 0.6 },
  wood: { texture: 'planks', tile: 1.5, level: 0.75, hue: 0.8, macro: 0.5, weather: 0.5, dust: 0.6 },
  timber: { texture: 'timber', tile: 0.9, level: 0.75, tint: 0.95, hue: 0.45, macro: 0.4, weather: 0.35, dust: 0.5 },
  marble: { texture: 'marble', tile: 3.2, level: 0.9, tint: 0.9, hue: 0.3, macro: 0.2, weather: 0.12, rough: [0.5, 0.24], bump: 0.5, slabs: [0.9, 0.9] },
  cloth: { texture: 'weave', tile: 0.35, level: 0.85, hue: 0, macro: 0.35, weather: 0.35, dust: 0.6, bump: 1.4, rough: [0.2, 0.75], side: DoubleSide },
  sacking: { texture: 'sacking', tile: 0.4, level: 0.8, hue: 0.7, macro: 0.4, weather: 0.4, bump: 1.4, side: DoubleSide },
  /** Fired clay, painted wood, spices, fruit: small solid-coloured things. */
  plain: { texture: 'limewash', tile: 0.9, level: 0.85, hue: 0.15, macro: 0.3, weather: 0.25, dust: 0.5, bump: 0.6, rough: [0.4, 0.42] },
  brass: { texture: 'iron', tile: 0.5, level: 0.62, tint: 1, hue: 0.15, macro: 0.5, weather: 0.2, dust: 0.6, metalness: 0.95, rough: [0.4, 0.2] },
  iron: { texture: 'iron', tile: 0.6, level: 0.5, hue: 0.5, macro: 0.5, weather: 0.3, metalness: 0.8, rough: [0.5, 0.35] },
  thatch: { texture: 'thatch', tile: 1.6, level: 0.8, hue: 0.4, macro: 0.7, weather: 0.6, dust: 0.3 },
  turf: { texture: 'turf', tile: 2.4, level: 0.7, tint: 1, hue: 0.6, macro: 0.9 },
  bark: { texture: 'bark', tile: 1.3, level: 0.8, hue: 0.6, macro: 0.4 },
  leather: { texture: 'leather', tile: 0.6, level: 0.8, hue: 0.3, macro: 0.3, rough: [0.8, 0.1] },
  /** Loose straw for a man to get into. It has a little light of its own (below), to read as straw in a dark corner. */
  straw: { texture: 'thatch', tile: 0.7, level: 1.05, tint: 1, hue: 0.4, macro: 0.5, bump: 1.6 },
  foliage: { texture: 'turf', tile: 0.8, level: 0.6, hue: 0.4, macro: 0.8, bump: 1.6, rough: [0.4, 0.5] },
} as const satisfies Record<string, Surface>;

/** How a photographed surface shows a piece's tint: its brightness, and how much of the tint's own saturation is left. */
export function toneOf(key: keyof typeof SURFACES): { level: number; tint: number } {
  const surface: Surface = SURFACES[key];
  return { level: surface.level ?? 1, tint: surface.tint ?? 0.85 };
}

/** One surface for whole streets seen from afar: colours come from the pieces, with the weather of a stone wall. */
export function farTownMaterial(): Promise<MeshStandardMaterial> {
  return surfaceMaterial('farTown', { texture: 'ashlar', tile: 2.9, level: 1, tint: 1, hue: 0.7, macro: 0.6, weather: 1, side: DoubleSide });
}

export async function createMaterials(): Promise<Record<MaterialKey, Material>> {
  const [water, ...entries] = await Promise.all([
    waterMaterial(),
    ...Object.entries(SURFACES).map(async ([key, surface]) => [key, await surfaceMaterial(key, surface)] as const),
  ]);
  const surfaces = Object.fromEntries(entries) as Record<keyof typeof SURFACES, MeshStandardMaterial>;
  // Glass-smooth brass and iron reflect; painted-on tints stay metal-coloured because metal has no other colour.
  (surfaces.brass as MeshStandardMaterial).color = new Color(0xffd08a);
  (surfaces.straw as MeshStandardMaterial).emissive = new Color(0x2e2408);
  return {
    ...surfaces,
    water,
    dark: new MeshStandardMaterial({ color: 0x140d0a, roughness: 1, vertexColors: true }),
    interior: new MeshStandardMaterial({ color: 0x2a1a12, emissive: 0x1c0c04, roughness: 1, vertexColors: true }),
    glow: new MeshBasicMaterial({ map: lanternTexture(), color: new Color(9.0, 4.3, 1.5), vertexColors: true }),
    jali: new MeshStandardMaterial({
      map: repeating(jaliTexture()), alphaTest: 0.5, side: DoubleSide, roughness: 0.9, vertexColors: true,
    }),
    carpet: new MeshStandardMaterial({ map: carpetTexture(), roughness: 1, side: DoubleSide, vertexColors: true }),
    dust: new MeshStandardMaterial({
      map: dustTexture(), color: 0xb8946a, roughness: 1, transparent: true, depthWrite: false, opacity: 0.55,
      polygonOffset: true, polygonOffsetFactor: -2, vertexColors: true,
    }),
  };
}

function repeating(tex: Texture): Texture {
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}
