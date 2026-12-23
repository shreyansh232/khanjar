// Pre-renders the mini-map's ground: every building, wall, tower and room footprint drawn once, in ink on
// a transparent canvas, so each frame only has to rotate and blit it.
import { NEAR_BANK } from '../world/agra/sites';
import type { Bounds, Footprint } from './minimapMath';

/** Pixels per metre of the pre-rendered canvas. */
export const BASE_SCALE = 3;

const INK = '#23160d';
/** Tall masonry (the fort's walls and towers) reads darker than houses and stalls. */
const FORT_HEIGHT = 10;
/** The river, and the wet line along its bank. */
const WATER = { fill: '#7f9696', line: '#3d5052' } as const;
const FILLS = { low: '#a88c5c', house: '#7a5d3c', fort: '#3f2a18' } as const;

export interface BaseMap {
  readonly canvas: HTMLCanvasElement;
  readonly bounds: Bounds;
}

export function renderBase(footprints: readonly Footprint[], bounds: Bounds): BaseMap {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((bounds.maxX - bounds.minX) * BASE_SCALE);
  canvas.height = Math.ceil((bounds.maxZ - bounds.minZ) * BASE_SCALE);
  const g = canvas.getContext('2d');
  if (!g) return { canvas, bounds };
  g.lineJoin = 'round';
  drawRiver(g, bounds, canvas.height);
  // Short things first so towers and walls draw over them.
  for (const f of [...footprints].sort((a, b) => a.height - b.height)) {
    const x = (f.x0 - bounds.minX) * BASE_SCALE;
    const y = (f.z0 - bounds.minZ) * BASE_SCALE;
    const w = (f.x1 - f.x0) * BASE_SCALE;
    const h = (f.z1 - f.z0) * BASE_SCALE;
    g.fillStyle = f.height >= FORT_HEIGHT ? FILLS.fort : f.height >= 5 ? FILLS.house : FILLS.low;
    g.fillRect(x, y, w, h);
    g.strokeStyle = INK;
    g.globalAlpha = 0.7;
    g.lineWidth = 1.2;
    g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    g.globalAlpha = 1;
  }
  return { canvas, bounds };
}

/** Water from the city's bank to the map's edge. */
function drawRiver(g: CanvasRenderingContext2D, bounds: Bounds, bottom: number): void {
  const bank = NEAR_BANK.map(([x, z]) => [(x - bounds.minX) * BASE_SCALE, (z - bounds.minZ) * BASE_SCALE] as const);
  g.beginPath();
  for (const [x, y] of bank) g.lineTo(x, y);
  g.strokeStyle = WATER.line;
  g.lineWidth = 3;
  g.stroke();
  g.lineTo(-BASE_SCALE, 0);
  g.lineTo(-BASE_SCALE, bottom);
  g.fillStyle = WATER.fill;
  g.fill();
}
