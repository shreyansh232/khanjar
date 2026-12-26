// Pure screen-space maths for world markers: NDC → pixels, clamped to the screen edge.

export interface Ndc {
  x: number;
  y: number;
  /** > 1 means the point is behind the camera. */
  z: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
  /** False when the point was pushed to the edge (off-screen or behind). */
  onScreen: boolean;
}

/** Margin for markers on screen (so they never half-vanish at the very edge), px. */
const INSIDE_MARGIN = 10;

/** Converts projected NDC to pixels; off-screen points stick to the edge, `margin` px in. */
export function toScreen(ndc: Ndc, width: number, height: number, margin: number): ScreenPoint {
  const behind = ndc.z > 1;
  let x = behind ? -ndc.x : ndc.x;
  let y = behind ? -ndc.y : ndc.y;
  const inside = !behind && Math.abs(x) <= 1 && Math.abs(y) <= 1;
  if (!inside) {
    // Push along the ray from the centre so the marker points the right way.
    const scale = Math.max(Math.abs(x), Math.abs(y), 1e-6);
    x /= scale;
    y /= scale;
    if (behind && y > -0.2) y = -1;
  }
  // A marker that is on screen stays exactly over its target; only pinned ones keep the wide margin.
  const m = inside ? Math.min(margin, INSIDE_MARGIN) : margin;
  const px = clamp((x * 0.5 + 0.5) * width, m, width - m);
  const py = clamp((-y * 0.5 + 0.5) * height, m, height - m);
  return { x: px, y: py, onScreen: inside };
}

/** What the HUD keeps along the edges, px: the mini-map at the top right, health and blade at the bottom left. */
const MAP_CORNER = { width: 240, height: 250 } as const;
const HEALTH_CORNER = { width: 340, height: 220 } as const;
/** Pinned markers stay below the objective card and gaze meter along the top. */
const PINNED_TOP = 150;

/** How far down the screen a marker pinned at (x, y) may sit and lie on nothing of the HUD's. */
export function clearOfHud(x: number, y: number, width: number, height: number): number {
  if (x > width - MAP_CORNER.width) return Math.max(y, MAP_CORNER.height);
  const below = Math.max(y, PINNED_TOP);
  return x < HEALTH_CORNER.width ? Math.min(below, height - HEALTH_CORNER.height) : below;
}

/** Marker size factor: large up close, shrinking with distance. */
export function distanceScale(distance: number): number {
  return clamp(14 / Math.max(distance, 0.1), 0.7, 1.3);
}

/** An opportunity is pointed out from this close, fully by `full`, and only about on the viewer's level, m. */
export const HINT = { range: 35, full: 22, level: 4.5 } as const;

/** How strongly to mark an opportunity at `at` for someone at `from`: 0 (not at all) to 1. */
export function hintStrength(from: { x: number; y: number; z: number }, at: { x: number; y: number; z: number }): number {
  const distance = Math.hypot(at.x - from.x, at.z - from.z);
  if (distance >= HINT.range || Math.abs(at.y - from.y) > HINT.level) return 0;
  return clamp((HINT.range - distance) / (HINT.range - HINT.full), 0, 1);
}

/** The last-seen mark tells him nothing while he is still there: none within `near` m of the place, full from `far`. */
const TRAIL = { near: 3, far: 6 } as const;

/** How strongly to show where he was last seen, for someone at `from`: 0 (not at all) to 1. */
export function trailStrength(from: { x: number; y: number; z: number }, at: { x: number; y: number; z: number }): number {
  const distance = Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z);
  return clamp((distance - TRAIL.near) / (TRAIL.far - TRAIL.near), 0, 1);
}

/** Room a marker's label takes, px. */
const LABEL = { width: 170, height: 34 };

/** Which labels to drop so none lies over another: `at` is in order of importance, the first keeps its label. */
export function overlapping(at: readonly { x: number; y: number }[]): boolean[] {
  const kept: { x: number; y: number }[] = [];
  return at.map((p) => {
    const over = kept.some((k) => Math.abs(k.x - p.x) < LABEL.width && Math.abs(k.y - p.y) < LABEL.height);
    if (!over) kept.push(p);
    return over;
  });
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}
