// A row of square piers carrying a beam, with a cusped arch drawn in every bay — the galleries of the
// palace and the open fronts of the stable and the audience hall. Piers and beam are colliders.
import { place } from './batch';
import { colour, cs, type Kit } from './fortKit';
import type { MaterialKey } from './materials';
import { cuspedArch } from './arches';
import { archHeight } from './shapes';

export interface ArcadeSpec {
  /** Direction of the row; `line` is its coordinate on the other axis. */
  axis: 'x' | 'z';
  line: number;
  /** Centres of the first and last pier along the axis, and the number of bays between them. */
  from: number;
  to: number;
  bays: number;
  /** Underside of the beam (and the arch crowns) and its top. */
  top: number;
  beam: number;
  tag: string;
  mat: MaterialKey;
  color: string;
  /** Thickness of the row across its axis. */
  depth: number;
  /** Colour of the flowers carved in the spandrels; the stone's own when left out. */
  inlay?: string;
}

const PIER = 0.6;

export function arcade(kit: Kit, o: ArcadeSpec): void {
  const alongX = o.axis === 'x';
  const at = (u: number): [number, number] => (alongX ? [u, o.line] : [o.line, u]);
  const size = (len: number, h: number): [number, number, number] => (alongX ? [len, h, o.depth] : [o.depth, h, len]);
  const bay = (o.to - o.from) / o.bays;
  for (let i = 0; i <= o.bays; i++) {
    const [x, z] = at(o.from + bay * i);
    kit.solid(cs(x, 0, z, ...size(PIER, o.top)), o.mat, o.color, { tag: o.tag });
    kit.skin(cs(x, 0, z, ...size(PIER + 0.2, 0.3)), o.mat, o.color);
    kit.skin(cs(x, o.top - 0.35, z, ...size(PIER + 0.16, 0.25)), o.mat, o.color);
  }
  const [mx, mz] = at((o.from + o.to) / 2);
  kit.solid(cs(mx, o.top, mz, ...size(o.to - o.from + PIER, o.beam - o.top)), o.mat, o.color, { tag: o.tag });
  const opening = bay - PIER;
  const spring = o.top - 0.05 - archHeight(opening, 0);
  const arch = cuspedArch(opening, spring, 0.04, 0.2);
  const petal = Math.min(0.42, opening * 0.16);
  kit.deco((batch) => {
    for (let i = 0; i < o.bays; i++) {
      const [x, z] = at(o.from + bay * (i + 0.5));
      for (const side of [-1, 1]) {
        const base = place(x, 0, z, alongX ? (side > 0 ? 0 : Math.PI) : (side > 0 ? Math.PI / 2 : -Math.PI / 2)).multiply(place(0, 0, o.depth / 2 - 0.2));
        batch.add(o.mat, arch.frame, base, { color: colour(o.color), worldUV: true });
        batch.add(o.mat, arch.rib, base, { color: colour(o.color) });
        for (const s of [-1, 1]) {
          batch.add(o.mat, arch.flower, base.clone().multiply(place(s * (opening / 2 - petal * 0.62), o.top - petal * 0.62, 0.195, 0, petal, petal, 0.5)), { color: colour(o.inlay ?? o.color) });
        }
      }
    }
  });
}
