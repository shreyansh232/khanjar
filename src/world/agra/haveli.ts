// A courtyard house worked out into solid wings (houses like any other, so they climb and carry roofs the same way)
// and the covered passage that lets the street into the court.
import type { BoxSpec } from '../fortLayout';
import { house, type Haveli, type House, type Rect, type Side, type Topping } from './types';

/** The passage: wide enough for a laden bullock, low enough for a room over it. */
const PASSAGE = { width: 2.4, height: 3 } as const;

interface Wing {
  side: Side;
  rect: Rect;
  h: number;
  topping: Topping;
}

/** North and south wings run the full width; east and west ones close the gaps between them. */
function wings(v: Haveli): Wing[] {
  const [x0, z0, x1, z1] = v.rect;
  const [cx0, cz0, cx1, cz1] = v.court;
  const [n, e, s, w] = v.heights;
  const [tn, te, ts, tw] = v.toppings;
  return [
    { side: 'n', rect: [x0, cz1, x1, z1], h: n, topping: tn },
    { side: 'e', rect: [x0, cz0, cx0, cz1], h: e, topping: te },
    { side: 's', rect: [x0, z0, x1, cz0], h: s, topping: ts },
    { side: 'w', rect: [cx1, cz0, x1, cz1], h: w, topping: tw },
  ];
}

const along = (side: Side): 'x' | 'z' => (side === 'n' || side === 's' ? 'x' : 'z');

function split(w: Wing, at: number): [Rect, Rect, Rect] {
  const [x0, z0, x1, z1] = w.rect;
  const [a, b] = [at - PASSAGE.width / 2, at + PASSAGE.width / 2];
  return along(w.side) === 'x'
    ? [[x0, z0, a, z1], [a, z0, b, z1], [b, z0, x1, z1]]
    : [[x0, z0, x1, a], [x0, a, x1, b], [x0, b, x1, z1]];
}

/** The wings as houses; the gate wing becomes two with the passage between them. */
export function haveliHouses(v: Haveli): House[] {
  return wings(v).flatMap((w) => {
    if (w.side !== v.gate) return [house(`${v.id}-${w.side}`, w.rect, w.h, v.style, { topping: w.topping, family: v.id })];
    const [first, , last] = split(w, v.gateAt);
    return [
      house(`${v.id}-${w.side}1`, first, w.h, v.style, { family: v.id }),
      house(`${v.id}-${w.side}2`, last, w.h, v.style, { topping: w.topping, family: v.id }),
    ];
  });
}

/** The chamber over the passage: its underside is the passage's ceiling, its top joins the wing's roof. */
export function passageRoom(v: Haveli): BoxSpec {
  const wing = wings(v).find((w) => w.side === v.gate)!;
  const [, [x0, z0, x1, z1]] = split(wing, v.gateAt);
  return [x0, PASSAGE.height, z0, x1, wing.h, z1];
}
