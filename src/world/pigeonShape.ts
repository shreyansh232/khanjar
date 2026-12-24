// The shape of a rock pigeon, as Agra kept them on its roofs: blue-grey, a neck that shines green and violet, two dark
// bars on the wing and a dark band across the tail. Pure geometry with a colour at every corner, 1 unit = 1 m,
// facing +Z; `src/game/pigeon.ts` hangs the parts on joints, and the coop's birds at rest are made of the plainest of it.
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';

type Point = readonly [x: number, y: number, z: number];
/** A cross-section of a body: where along it, how high its middle, half its width and height. */
type Ring = readonly [z: number, y: number, w: number, h: number];

const GREY = new Color(0x868e9a);
const PALE = new Color(0xa3abb7);
const RUMP = new Color(0xc6cad0);
const BREAST = new Color(0x776f80);
const HEAD = new Color(0x4d5866);
const GREEN = new Color(0x2f6a55);
const VIOLET = new Color(0x6b4470);
const DARK = new Color(0x2a2e36);
const BILL = new Color(0x33343a);
const CERE = new Color(0xe2ddd6);
const EYE = new Color(0xd0601c);
const FEET = new Color(0xb1483c);

/** Gathers corners and faces; corners that are shared are lit smoothly across. */
class Shape {
  private readonly at: number[] = [];
  private readonly colour: number[] = [];
  private readonly faces: number[] = [];

  corner([x, y, z]: Point, { r, g, b }: Color): number {
    this.at.push(x, y, z);
    this.colour.push(r, g, b);
    return this.at.length / 3 - 1;
  }

  face(...corners: number[]): void {
    for (let i = 2; i < corners.length; i++) this.faces.push(corners[0], corners[i - 1], corners[i]);
  }

  /** A skin over cross-sections, round ones of `sides` corners, closed at both ends. */
  loft(rings: readonly Ring[], sides: number, colour: (z: number, up: number) => Color): void {
    const rows = rings.map(([z, y, w, h]) => Array.from({ length: sides }, (_, i) => {
      const turn = (i / sides) * Math.PI * 2;
      return this.corner([Math.cos(turn) * w, y + Math.sin(turn) * h, z], colour(z, Math.sin(turn)));
    }));
    for (let r = 1; r < rows.length; r++) {
      for (let i = 0; i < sides; i++) this.face(rows[r - 1][i], rows[r - 1][(i + 1) % sides], rows[r][(i + 1) % sides], rows[r][i]);
    }
    this.face(...[...rows[0]].reverse());
    this.face(...rows[rows.length - 1]);
  }

  /** A feather lying flat: from `root` it points `turn` radians outward of straight back, and ends round. */
  feather([x, y, z]: Point, turn: number, length: number, width: number, from: Color, to: Color, droop = 0): void {
    const [ax, az] = [Math.sin(turn), -Math.cos(turn)];
    const at = (along: number, aside: number): Point =>
      [x + ax * along * length - az * aside * width, y - droop * along * along, z + az * along * length + ax * aside * width];
    const banded = from.clone().lerp(to, 0.25);
    const [a, b] = [this.corner(at(0, -0.3), from), this.corner(at(0, 0.3), from)];
    const [c, d] = [this.corner(at(0.68, 0.5), banded), this.corner(at(0.68, -0.5), banded)];
    const [e, f] = [this.corner(at(0.74, 0.5), to), this.corner(at(0.74, -0.5), to)];
    const [g, h] = [this.corner(at(1, 0.24), to), this.corner(at(1, -0.24), to)];
    this.face(a, b, c, d);
    this.face(d, c, e, f);
    this.face(f, e, g, h);
  }

  /** A curved sheet over a grid, given by the shares along and across it where its lines run. */
  sheet(along: readonly number[], across: readonly number[], point: (u: number, v: number) => Point, colour: (u: number, v: number) => Color): void {
    const rows = along.map((u) => across.map((v) => this.corner(point(u, v), colour(u, v))));
    for (let i = 1; i < along.length; i++) {
      for (let j = 1; j < across.length; j++) this.face(rows[i - 1][j - 1], rows[i][j - 1], rows[i][j], rows[i - 1][j]);
    }
  }

  done(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.at, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colour, 3));
    geometry.setIndex(this.faces);
    geometry.computeVertexNormals();
    return geometry;
  }
}

const even = (steps: number): number[] => Array.from({ length: steps + 1 }, (_, i) => i / steps);
/** Shares across something, with a line close by on either side of where a band begins or ends: its edge is sharp then. */
const edged = (steps: readonly number[], edges: readonly number[]): number[] => [...steps, ...edges.flatMap((at) => [at - 0.006, at + 0.006])].sort((a, b) => a - b);
const within = (at: number, bands: readonly (readonly [number, number])[]): boolean => bands.some(([from, to]) => at > from && at < to);

const TRUNK: readonly Ring[] = [
  [-0.135, 0.012, 0.01, 0.006], [-0.105, 0.01, 0.026, 0.017], [-0.07, 0.005, 0.04, 0.031], [-0.03, 0, 0.051, 0.044],
  [0.01, -0.003, 0.057, 0.052], [0.045, -0.002, 0.056, 0.054], [0.075, 0.004, 0.049, 0.049], [0.1, 0.013, 0.036, 0.037], [0.117, 0.022, 0.02, 0.022],
];
/** Along +Z from the breast to the skull; the joint turns it up. */
const NECK: readonly Ring[] = [
  [-0.03, 0, 0.034, 0.034], [-0.01, 0, 0.0405, 0.0405], [0.006, 0, 0.038, 0.039], [0.02, 0, 0.0335, 0.035], [0.034, 0, 0.029, 0.031],
  [0.048, 0, 0.025, 0.027], [0.062, 0, 0.022, 0.024], [0.078, 0, 0.019, 0.02],
];
export const NECK_LENGTH = 0.066;
const SKULL: readonly Ring[] = [
  [-0.024, 0.002, 0.008, 0.009], [-0.017, 0.003, 0.016, 0.017], [-0.003, 0.005, 0.0205, 0.022], [0.012, 0.004, 0.019, 0.02], [0.024, 0.001, 0.013, 0.014], [0.031, -0.002, 0.007, 0.008],
];

export function trunk(sides = 16): BufferGeometry {
  const shape = new Shape();
  shape.loft(TRUNK, sides, (z, up) => (z < -0.05 && up > 0 ? RUMP : z > 0.06 ? BREAST : z > 0.03 ? BREAST.clone().lerp(GREY, 0.6) : GREY));
  return shape.done();
}

/** From the breast up: violet, green, and the slate of the head. */
const SHINE: readonly (readonly [z: number, Color])[] = [[0, BREAST], [0.02, VIOLET], [0.038, GREEN], [0.052, GREEN], [0.066, HEAD]];

export function neck(sides = 14): BufferGeometry {
  const shape = new Shape();
  shape.loft(NECK, sides, (z) => {
    const next = SHINE.findIndex(([at]) => at >= z);
    if (next <= 0) return next ? HEAD : BREAST;
    const [[from, a], [to, b]] = [SHINE[next - 1], SHINE[next]];
    return a.clone().lerp(b, (z - from) / (to - from));
  });
  return shape.done();
}

export function head(): BufferGeometry {
  const shape = new Shape();
  shape.loft(SKULL, 12, () => HEAD);
  shape.loft([[0.026, -0.001, 0.007, 0.007], [0.037, -0.003, 0.0045, 0.0045], [0.048, -0.007, 0.0022, 0.0024]], 6, (z) => (z < 0.03 ? CERE : BILL));
  shape.loft([[0.029, 0.006, 0.005, 0.003], [0.035, 0.0035, 0.0045, 0.0025]], 6, () => CERE);
  for (const side of [-1, 1]) {
    const [x, y, z] = [side * 0.0178, 0.009, 0.013];
    for (const [out, wide, colour] of [[0, 0.0048, EYE], [0.0012, 0.0024, DARK]] as const) {
      const rim = Array.from({ length: 6 }, (_, i) => shape.corner([x + side * out, y + Math.sin(i * Math.PI / 3) * wide, z + Math.cos(i * Math.PI / 3) * wide], colour));
      shape.face(shape.corner([x + side * (out + 0.0016), y, z], colour), ...rim, rim[0]);
    }
  }
  return shape.done();
}

/** Twelve feathers spread a little; closed, the fan is drawn narrower. */
export function tail(): BufferGeometry {
  const shape = new Shape();
  const feathers = 11;
  for (let i = 0; i < feathers; i++) {
    const out = i / (feathers - 1) - 0.5;
    shape.feather([out * 0.022, 0.004 - Math.abs(out) * 0.008, -0.1], out * 0.95, 0.125, 0.03, GREY, DARK);
  }
  return shape.done();
}

/** Both legs, standing: the feet are this far under the breast, m. */
export const STANDS = 0.098;
export function legs(): BufferGeometry {
  const shape = new Shape();
  for (const side of [-1, 1]) {
    const x = side * 0.022;
    shape.sheet([0, 1], even(3), (u, v) => [x + Math.cos(v * Math.PI * 2) * 0.004, -0.045 - u * (STANDS - 0.048), Math.sin(v * Math.PI * 2) * 0.004], () => FEET);
    for (const [turn, length] of [[-0.5, 0.03], [0, 0.034], [0.5, 0.03], [Math.PI, 0.016]] as const) {
      const [toX, toZ] = [x + Math.sin(turn) * length, Math.cos(turn) * length];
      const [a, b, c] = [[x - 0.0035, -STANDS + 0.004, 0], [x + 0.0035, -STANDS + 0.004, 0], [toX, -STANDS, toZ]].map((p) => shape.corner(p as unknown as Point, FEET));
      shape.face(a, c, b);
    }
  }
  return shape.done();
}

/** From shoulder to wrist and from wrist to the end of the bones, m. */
export const WRIST = 0.13;
const HAND = 0.075;

/** The spread wing's inner half along +X from the shoulder: coverts with a bar across them, and the feathers of the arm under them. */
export function innerWing(): BufferGeometry {
  const shape = new Shape();
  const feathers = 8;
  for (let i = 0; i < feathers; i++) {
    const out = i / (feathers - 1);
    shape.feather([0.012 + out * (WRIST - 0.012), -0.002 - i * 0.0005, -0.035 + out * 0.025], 0.02 + out * 0.1, 0.1, 0.03, PALE, DARK, 0.006);
  }
  const bar = [[0.52, 0.8]] as const;
  shape.sheet(even(5), edged(even(4), bar.flat()), (u, v) => {
    const front = 0.03 + Math.sin(u * Math.PI * 0.5) * 0.04;
    return [u * (WRIST + 0.006), 0.012 * Math.sin(Math.PI * Math.min(1, v * 1.15 + 0.1)), front + (-0.065 + u * 0.02 - front) * v];
  }, (_, v) => (within(v, bar) ? DARK : PALE));
  return shape.done();
}

/** The outer half along +X from the wrist: ten long feathers fanned from straight back to nearly straight out. */
export function outerWing(): BufferGeometry {
  const shape = new Shape();
  const feathers = 10;
  for (let i = 0; i < feathers; i++) {
    const out = i / (feathers - 1);
    const length = 0.115 + 0.05 * Math.sin(Math.min(1, out * 1.25) * Math.PI * 0.62);
    shape.feather([out * HAND, -0.002 - i * 0.0005, 0.018 - out * 0.012], 0.12 + out * 1.12, length, 0.027 - out * 0.006, PALE, DARK, 0.008);
  }
  const bar = [[0.52, 0.8]] as const;
  shape.sheet(edged(even(4), [0.16]), edged(even(3), bar.flat()), (u, v) => {
    const front = 0.07 - u * u * 0.045;
    return [u * (HAND + 0.028), 0.009 * Math.sin(Math.PI * Math.min(1, v + 0.12)) * (1 - u * 0.6), front + (-0.045 + u * 0.05 - front) * v];
  }, (u, v) => (u < 0.16 && within(v, bar) ? DARK : PALE));
  return shape.done();
}

/** A folded wing on its own side of the body (+X): from the shoulder back to where the long feathers cross over the tail. */
const BARS = [[0.44, 0.52], [0.6, 0.69], [0.8, 2]] as const;
export function foldedWing(along = 8, across = 4, bars: readonly (readonly [number, number])[] = BARS): BufferGeometry {
  const shape = new Shape();
  shape.sheet(edged(even(along), bars.flat().filter((at) => at < 1)), even(across), (u, up) => {
    // From the belly up, so that its faces look outward.
    const v = 1 - up;
    // Its front edge lies under the feathers of the breast, and the bars run a little back toward the belly.
    const z = 0.086 - u * 0.27;
    const round = Math.sin(Math.PI * Math.min(1, u * 0.78 + 0.16));
    const [top, foot] = [0.016 + round * 0.036, 0.012 - round * 0.036 + u * u * 0.012];
    const wide = (0.012 + round * 0.05) * (1 - 0.55 * u * u);
    const bulge = Math.sin((0.16 + v * 0.7) * Math.PI);
    const tucked = Math.min(1, 0.72 + u * 2.6);
    return [wide * (0.32 + 0.74 * bulge) * tucked, top + (foot - top) * v, z - v * 0.03 * Math.sin(Math.PI * u)];
  }, (u) => (within(u, bars) ? DARK : PALE));
  return shape.done();
}

/** The same on the other side of the body, its faces still looking out. */
function mirrored(geometry: BufferGeometry): BufferGeometry {
  geometry.scale(-1, 1, 1);
  return geometry.setIndex([...geometry.getIndex()!.array].reverse());
}

/** A bird at rest with its head drawn in, its feet at the origin: some 140 triangles in parts of one colour each. */
export function roostingPigeon(): readonly (readonly [BufferGeometry, Color])[] {
  const lying = (geometry: BufferGeometry): BufferGeometry => geometry.rotateX(-0.2).translate(0, 0.055, 0);
  const skin = (rings: readonly Ring[]): BufferGeometry => {
    const shape = new Shape();
    shape.loft(rings, 6, () => GREY);
    return shape.done();
  };
  const wing = (): BufferGeometry => foldedWing(4, 2, []);
  return [
    [lying(skin([TRUNK[0], TRUNK[2], TRUNK[5], TRUNK[8]])), GREY],
    [lying(skin([[0.05, 0.02, 0.043, 0.04], [0.086, 0.046, 0.034, 0.034], [0.09, 0.08, 0.02, 0.016]])), GREEN],
    [lying(skin([[0.066, 0.078, 0.013, 0.014], [0.088, 0.08, 0.022, 0.023], [0.134, 0.064, 0.002, 0.003]])), HEAD],
    [lying(wing()), PALE],
    [lying(mirrored(wing())), PALE],
  ];
}
