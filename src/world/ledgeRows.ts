// The rows of handholds on a climbable facade, generated from its height: the chhajja (a shelf the
// climber pulls himself up onto), then string courses at most a reach apart up to the cornice.
// Climber dimensions here come from the rig (shoulder 1.36 m, arm 0.47 m, wrist 6 cm below the knuckles).

export const GROUND_STOREY = 3.3;
/** Standing on the chhajja: its slab top sits just above the grip line. */
export const SHELF_TOP = GROUND_STOREY + 0.04;

export const CLIMBER = {
  /** Grip line above the feet while hanging by straight-ish arms. */
  hang: 1.72,
  /** Body centre this far out beyond the grip line (puts the wrist within arm's length). */
  bodyOut: 0.22,
  /** Half-thickness of the torso, for clearance checks. */
  torso: 0.15,
  standingHeight: 1.75,
  /** Hands are this far apart along the wall. */
  handSpacing: 0.42,
  /** Ledge rows at most this far above the current one are reached by hanging. */
  maxReach: 1.55,
  /** Climbing onto a shelf (feet land on it) may span this far. */
  maxMount: 1.9,
} as const;

/** The first string course above the chhajja: hung from with the feet standing on the slab. */
export const LINTEL_Y = SHELF_TOP + CLIMBER.hang;
/** Rows above the lintel are spaced at most this far apart. */
const ROW_GAP = 1.4;
/** Visible depth of a string course. */
export const BAND_DEPTH = 0.12;
/** The jharokha occupies this band of the wall; rows whose body would overlap it are broken around it. */
export const BALCONY_Y = { bottom: GROUND_STOREY + 0.05, top: GROUND_STOREY + 2.4 } as const;
export const BALCONY_HALF_WIDTH = 1.05;

export type Span = readonly [from: number, to: number];

export interface LedgeRow {
  /** Height of the grip (the top edge of the ledge). */
  readonly y: number;
  /** How far the grip sits out from the wall plane. */
  readonly out: number;
  /** Height of the feet while hanging from this row (standing on the shelf when it is within reach). */
  readonly feet: number;
  /** A deep ledge a climber can stand on (the chhajja). */
  readonly shelf: boolean;
  /** Runs of the row along the wall (u, metres from the wall centre); gaps at balconies. */
  readonly spans: readonly Span[];
}

export function bodyOutOf(row: LedgeRow): number {
  return row.out + CLIMBER.bodyOut;
}

export interface RowParams {
  readonly top: number;
  readonly shelfDepth: number;
  readonly full: Span;
  readonly balconyU: number | null;
  /** A stretch of the wall without any handholds. */
  readonly bare?: Span;
  /** The stretch a ledge standing `out` off the wall may have holds in, when something hides the wall's ends. */
  readonly holds?: (out: number) => Span;
}

export function buildRows({ top, shelfDepth, full, balconyU, bare, holds }: RowParams): LedgeRow[] {
  const cornice = top - 0.12;
  const row = (y: number, feet: number): LedgeRow => ({
    y, out: BAND_DEPTH, feet, shelf: false, spans: spansAround(full, feet, balconyU),
  });
  const rows: LedgeRow[] = [
    { y: GROUND_STOREY, out: shelfDepth, feet: GROUND_STOREY - CLIMBER.hang, shelf: true, spans: [full] },
    row(LINTEL_Y, SHELF_TOP),
  ];
  const gaps = Math.ceil((cornice - LINTEL_Y) / ROW_GAP);
  for (let i = 1; i < gaps; i++) {
    const y = LINTEL_Y + ((cornice - LINTEL_Y) * i) / gaps;
    rows.push(row(y, y - CLIMBER.hang));
  }
  rows.push(row(cornice, cornice - CLIMBER.hang));
  if (!bare && !holds) return rows;
  return rows.map((r) => {
    const [from, to] = holds?.(r.out) ?? [-Infinity, Infinity];
    const gaps: Span[] = [[-Infinity, from], [to, Infinity], ...(bare ? [bare] : [])];
    return { ...r, spans: gaps.reduce((spans, gap) => spans.flatMap((span) => without(span, gap)), [...r.spans]) };
  });
}

/** Full-width runs, minus the balcony when the climber's body (feet to head) would pass through it. */
function spansAround(full: Span, feet: number, balconyU: number | null): Span[] {
  const overlaps = feet + CLIMBER.standingHeight > BALCONY_Y.bottom && feet < BALCONY_Y.top;
  if (balconyU === null || !overlaps) return [full];
  return without(full, [balconyU - BALCONY_HALF_WIDTH, balconyU + BALCONY_HALF_WIDTH]);
}

/** What `gap` leaves of `span` that a climber has room to hang from. */
function without([from, to]: Span, gap: Span): Span[] {
  return ([[from, Math.min(to, gap[0])], [Math.max(from, gap[1]), to]] as Span[]).filter(([a, c]) => c - a >= CLIMBER.handSpacing);
}

/** Intervals the body centre may occupy on `row`: each span shrunk by half the hand spacing. */
export function bodyIntervals(row: LedgeRow): Span[] {
  const half = CLIMBER.handSpacing / 2;
  return row.spans.map(([a, c]): Span => [a + half, c - half]).filter(([a, c]) => c >= a);
}

/**
 * Where the body may go to climb from `from` to `to` while hanging at `u`: the spot nearest `u` that
 * lies on the span of `from` the climber is on and on a span of `to` (so a balcony gap is skirted by
 * shimmying first). Null when the rows don't connect there.
 */
export function climbU(from: LedgeRow, to: LedgeRow, u: number): number | null {
  const own = bodyIntervals(from).find(([a, b]) => u >= a - 1e-6 && u <= b + 1e-6);
  if (!own) return null;
  const shared = bodyIntervals(to)
    .map(([c, d]): Span => [Math.max(own[0], c), Math.min(own[1], d)])
    .filter(([a, b]) => b >= a);
  const nearest = shared.map(([a, b]) => Math.min(b, Math.max(a, u))).sort((p, q) => Math.abs(p - u) - Math.abs(q - u));
  return nearest[0] ?? null;
}

/** The body interval of `row` containing `u` (the stretch the climber can shimmy along), or null. */
export function intervalAt(row: LedgeRow, u: number): Span | null {
  return bodyIntervals(row).find(([a, b]) => u >= a - 1e-6 && u <= b + 1e-6) ?? null;
}

/** Largest hand-to-hand gap from `lower` to `upper` the climber can make (mounting the shelf spans further). */
export function maxGap(lower: LedgeRow, upper: LedgeRow): number {
  return lower.shelf && upper.feet >= SHELF_TOP - 0.05 ? CLIMBER.maxMount : CLIMBER.maxReach;
}

/** The body position on `row` nearest `u` (the span it is on, or a neighbour), or null when `row` has no room. */
export function clampToRow(row: LedgeRow, u: number): number | null {
  const nearest = bodyIntervals(row).map(([a, b]) => Math.min(b, Math.max(a, u))).sort((p, q) => Math.abs(p - u) - Math.abs(q - u));
  return nearest[0] ?? null;
}

/**
 * Where a leap from `u` along `row` in `direction` lands: the near end of the next run (a gap such as a
 * balcony lies between), within `range`, or null when no hold lies that way.
 */
export function spanFrom(row: LedgeRow, u: number, direction: -1 | 1, range: number): number | null {
  const here = intervalAt(row, u);
  const ends = bodyIntervals(row)
    .filter((i) => i !== here && (direction > 0 ? i[0] > u : i[1] < u))
    .map((i) => (direction > 0 ? i[0] : i[1]))
    .filter((end) => Math.abs(end - u) <= range)
    .sort((p, q) => Math.abs(p - u) - Math.abs(q - u));
  return ends[0] ?? null;
}
