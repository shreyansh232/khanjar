// A row of square piers carrying a beam, with a cusped arch drawn in every bay — the galleries of the
// palace and the open fronts of the stable and the audience hall. Piers and beam are colliders.
import { place } from './batch';
import { colour, cs, type Kit } from './fortKit';
import type { MaterialKey } from './materials';
import { CylinderGeometry } from 'three';
import { archHeight, cuspedPishtaq } from './shapes';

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
  /** Colour of the inlay line round each arch. */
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
  const arch = cuspedPishtaq(opening, spring, 0.04, 0.2);
  kit.deco((batch) => {
    for (let i = 0; i < o.bays; i++) {
      const [x, z] = at(o.from + bay * (i + 0.5));
      for (const side of [-1, 1]) {
        const base = place(x, 0, z, alongX ? (side > 0 ? 0 : Math.PI) : (side > 0 ? Math.PI / 2 : -Math.PI / 2)).multiply(place(0, 0, o.depth / 2 - 0.2));
        batch.add(o.mat, arch.frame, base, { color: colour(o.color), worldUV: true });
        batch.add('plain', arch.inlay, base.clone().multiply(place(0, 0, 0.0)), { color: colour(o.inlay ?? '#2c4a7a') });
        for (const s of [-1, 1]) {
          batch.add('plain', DISC, base.clone().multiply(place(s * (opening / 2 - 0.12), o.top - 0.42, 0.2, 0, 0.18, 0.18, 0.04)), { color: colour('#c0392b') });
        }
      }
    }
  });
}

const DISC = new CylinderGeometry(0.5, 0.5, 1, 10).rotateX(Math.PI / 2);
