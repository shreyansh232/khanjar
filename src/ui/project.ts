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

/** Marker size factor: large up close, shrinking with distance. */
export function distanceScale(distance: number): number {
  return clamp(14 / Math.max(distance, 0.1), 0.7, 1.3);
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}
