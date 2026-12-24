// A person across a square is forty pixels tall: the stand-in's own corners, joined where they lie close together, are
// enough. Only the list of triangles is new; positions, dye and bone weights are the stand-in's, already on the card.
import { BufferGeometry, Uint16BufferAttribute, type BufferAttribute } from 'three';

/** Corners closer than this share of the person's height are joined: about 7 cm. */
const JOIN = 0.04;

const made = new WeakMap<BufferGeometry, BufferGeometry>();
/** People of one model differ only in their dye: by the positions they share, the triangles all of them are drawn with. */
const triangles = new WeakMap<object, BufferAttribute>();

/** `source` with a fraction of its triangles. Made once for each geometry. */
export function thinned(source: BufferGeometry): BufferGeometry {
  let thin = made.get(source);
  if (thin) return thin;
  thin = new BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) thin.setAttribute(name, attribute);
  thin.setIndex(trianglesFor(source));
  thin.boundingSphere = source.boundingSphere;
  made.set(source, thin);
  return thin;
}

function trianglesFor(source: BufferGeometry): BufferAttribute {
  const model = source.getAttribute('position');
  let index = triangles.get(model);
  if (!index) triangles.set(model, (index = new Uint16BufferAttribute(joined(source), 1)));
  return index;
}

/** Triangles between the first corners of the cells their own corners fall in, without the ones that vanish. */
function joined(source: BufferGeometry): number[] {
  const position = source.getAttribute('position') as BufferAttribute;
  const [low, high] = bounds(position);
  const cell = Math.max(...high.map((v, i) => v - low[i])) * JOIN;
  const first = new Map<number, number>();
  const own = Array.from({ length: position.count }, (_, i) => {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)].map((v, k) => Math.floor((v - low[k]) / cell));
    const key = x + 64 * (y + 64 * z);
    if (!first.has(key)) first.set(key, i);
    return first.get(key)!;
  });
  const at = source.index ? (i: number) => own[source.index!.getX(i)] : (i: number) => own[i];
  const out: number[] = [];
  for (let i = 0; i < (source.index ?? position).count; i += 3) {
    const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
    if (a !== b && b !== c && c !== a) out.push(a, b, c);
  }
  return out;
}

function bounds(position: BufferAttribute): [low: number[], high: number[]] {
  const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let i = 0; i < position.count; i++) {
    for (let k = 0; k < 3; k++) {
      const v = position.getComponent(i, k);
      low[k] = Math.min(low[k], v);
      high[k] = Math.max(high[k], v);
    }
  }
  return [low, high];
}
