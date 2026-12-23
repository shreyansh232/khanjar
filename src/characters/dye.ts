// Dyes: a garment's vertices say which piece of the outfit they belong to; a palette says what colour that piece is.
import { BufferAttribute, Color, type BufferGeometry } from 'three';

/** Pieces of an outfit, in the order the tailor's tool numbers them (tools: public/assets/characters/ATTRIBUTION.md). */
export const SLOTS = [
  'skin', 'main', 'second', 'pale', 'sash', 'turban', 'trim', 'leather', 'strap', 'sole', 'steel', 'mail', 'gold', 'hair', 'fur', 'wood',
  'red', 'dark', 'white', 'legs', 'jade', 'lacquer', 'green',
] as const;
export type Slot = (typeof SLOTS)[number];
export type Palette = Partial<Record<Slot, number>>;

/** What a piece is made of when nobody chose otherwise: undyed cotton, tanned hide, iron, gilt. */
const UNDYED: Record<Slot, number> = {
  skin: 0xab8261, main: 0x8a6a4a, second: 0x8a6a4a, pale: 0xd8cfb8, sash: 0x9a3226, turban: 0xd8cfb8, trim: 0xb98a3e, leather: 0x5a3a24,
  strap: 0x3a2618, sole: 0x4a3a2a, steel: 0xb4b2ac, mail: 0x77777a, gold: 0xe0b060, hair: 0x1c1613, fur: 0x7a5a3c, wood: 0x5a3b22, red: 0x9c2018,
  dark: 0x221c1a, white: 0xe4ddcb, legs: 0xd8cfb8, jade: 0x9fb08c, lacquer: 0x7a2c1c, green: 0x2f4a36,
};

/** A copy of `source` sharing every buffer but coloured by `palette`. */
export function dyed(source: BufferGeometry, palette: Palette): BufferGeometry {
  const look = source.getAttribute('_look');
  const worn: Palette = { legs: palette.pale, ...palette }; // trousers go with the other undyed pieces unless told otherwise
  const pots = SLOTS.map((slot) => new Color(worn[slot] ?? UNDYED[slot]));
  const colour = new Uint16Array(look.count * 4);
  for (let i = 0; i < look.count; i++) {
    const { r, g, b } = pots[Math.round(look.getX(i) * (look.normalized ? 255 : 1))];
    colour.set([r * 65535, g * 65535, b * 65535, 65535], i * 4);
  }
  const out = source.clone();
  for (const [name, attribute] of Object.entries(source.attributes)) out.setAttribute(name, attribute);
  out.setIndex(source.getIndex());
  out.setAttribute('color', new BufferAttribute(colour, 4, true));
  return out;
}
