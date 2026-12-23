import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BounceGrid, gridAround, type GridSpec } from './bounceGrid';

const SPEC: GridSpec = { min: [0, 0, 0], cells: [12, 6, 12], size: [1, 1, 1] };
/** A 4 m room with 0.3 m walls and a roof, with or without a doorway on its +x side. */
function room(door: boolean): Box3[] {
  const wall = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box3 =>
    new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1));
  const front = door
    ? [wall(5.9, 0, 2, 6.2, 4, 3), wall(5.9, 0, 5, 6.2, 4, 6), wall(5.9, 2, 3, 6.2, 4, 5)]
    : [wall(5.9, 0, 2, 6.2, 4, 6)];
  return [...front, wall(1.9, 0, 2, 2.2, 4, 6), wall(2, 0, 1.9, 6, 4, 2.2), wall(2, 0, 5.9, 6, 4, 6.2), wall(2, 3.9, 2, 6, 4.2, 6)];
}
const SUN = new Vector3(0.6, 0.6, 0.1).normalize();

function lightAt(grid: BounceGrid, x: number, y: number, z: number): number {
  return grid.light[grid.index(x, y, z) * 3];
}

function sunlit(door: boolean): BounceGrid {
  const grid = new BounceGrid(SPEC, room(door));
  grid.addSun(SUN);
  grid.spread();
  return grid;
}

describe('BounceGrid', () => {
  it('keeps the sun off a roofed floor and lets it onto open ground', () => {
    const grid = new BounceGrid(SPEC, room(false));
    expect(grid.sees(4, 0, 4, SUN)).toBe(false);
    expect(grid.sees(9, 0, 9, SUN)).toBe(true);
  });

  it('leaves a sealed room dark, and lights one with a doorway from the door inward', () => {
    expect(lightAt(sunlit(false), 3, 0, 4)).toBe(0);
    const open = sunlit(true);
    expect(lightAt(open, 5, 0, 4)).toBeGreaterThan(lightAt(open, 2, 0, 4));
    expect(lightAt(open, 2, 0, 4)).toBeGreaterThan(0);
  });

  it('spreads a lamp inside its room only', () => {
    const grid = new BounceGrid(SPEC, room(false));
    grid.addGlow({ at: new Vector3(4, 1.5, 4), color: [4, 2, 1] });
    grid.spread();
    expect(lightAt(grid, 3, 1, 3)).toBeGreaterThan(0);
    expect(lightAt(grid, 9, 1, 4)).toBe(0);
  });

  it('covers whatever ground it is given, in coarser cells when there is more of it', () => {
    const plot = (w: number): Box3[] => [new Box3(new Vector3(0, 0, 0), new Vector3(w, 5, 100))];
    expect(gridAround(plot(100)).size[0]).toBe(1);
    const wide = gridAround(plot(900));
    expect(wide.size[0]).toBeGreaterThan(1);
    expect(wide.cells[0] * wide.size[0]).toBeGreaterThanOrEqual(908);
  });
});
