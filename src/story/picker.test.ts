import { Box3, BoxGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Face, Limb } from './performer';
import { framed, pickSingle, pickTwo, project, segmentDistance, sideOf, visibility, type Surroundings } from './picker';
import { spaceOf } from './space';

const face = (x: number, y: number, z: number, dir: [number, number, number]): Face => ({
  at: new Vector3(x, y, z), dir: new Vector3(...dir).normalize(), up: new Vector3(0, 1, 0),
});

/** Walls given as boxes, both as triangles to see past and as solids to stay out of. */
function room(boxes: Box3[], people: Surroundings['people'] = new Map()): Surroundings {
  const soup = boxes.flatMap((box) => {
    const size = box.getSize(new Vector3());
    const mid = box.getCenter(new Vector3());
    return Array.from(new BoxGeometry(size.x, size.y, size.z).translate(mid.x, mid.y, mid.z).toNonIndexed().getAttribute('position').array);
  });
  return { space: spaceOf(new Float32Array(soup), boxes), people, floor: 0, aspect: 16 / 9 };
}
const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box3 =>
  new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1));

const A = face(0, 1.6, 0, [0, 0, 1]);
const B = face(0, 1.6, 1.2, [0, 0, -1]);

describe('pickSingle', () => {
  it('in the open takes a three-quarter view near eye level, with the face framed', () => {
    const picked = pickSingle({ subject: A, size: 0.3 }, room([]));
    const angle = A.dir.angleTo(picked.pos.clone().sub(A.at)) * (180 / Math.PI);
    expect(angle).toBeGreaterThan(14);
    expect(angle).toBeLessThan(50);
    expect(Math.abs(picked.pos.y - 1.6)).toBeLessThan(0.4);
    expect(framed(A, picked, 16 / 9)).toBe(true);
    expect(picked.score).toBeGreaterThan(0.9);
  });

  it('keeps the light on the face, and the sky off the back of it', () => {
    const sunBehind = { ...room([]), sun: new Vector3(-1, 0.6, -0.4).normalize() };
    const lit = pickSingle({ subject: A, size: 0.3 }, sunBehind);
    expect(lit.pos.x).toBeLessThan(0); // the sun's side of him
    expect(lit.shade).toBeLessThan(0.1);
    const skyOnOneSide = { ...room([]), sky: (_: Vector3, toward: Vector3) => toward.x > 0 };
    expect(pickSingle({ subject: A, size: 0.3 }, skyOnOneSide).pos.x).toBeGreaterThan(0);
  });

  it('leaves out of the picture someone who does not belong in it', () => {
    const picked = pickSingle({ subject: A, size: 0.3 }, room([]));
    const behind = A.at.clone().add(A.at.clone().sub(picked.pos));
    const lurker = face(behind.x, 1.6, behind.z, [0, 0, 1]);
    const without = pickSingle({ subject: A, size: 0.3 }, { ...room([]), without: [lurker] });
    expect(Math.abs(project(lurker.at, without, 16 / 9).x)).toBeGreaterThan(1);
  });

  it('moves round a door frame that would hide the face', () => {
    const open = pickSingle({ subject: A, size: 0.3 }, room([]));
    const between = open.pos.clone().lerp(A.at, 0.5);
    const post = box(between.x - 0.15, 0, between.z - 0.15, between.x + 0.15, 3, between.z + 0.15);
    const around = room([post]);
    const picked = pickSingle({ subject: A, size: 0.3 }, around);
    expect(visibility(A, open.pos, around)).toBeLessThan(1);
    expect(visibility(A, picked.pos, around)).toBe(1);
  });

  it('finds a view inside a cell barely wider than a man', () => {
    const cell = room([box(-1.2, 0, -1.2, -1, 3, 1.4), box(1, 0, -1.2, 1.2, 3, 1.4), box(-1.2, 0, -1.2, 1.2, 3, -1), box(-1.2, 0, 1.2, 1.2, 3, 1.4)]);
    const picked = pickSingle({ subject: A, size: 0.3 }, cell);
    expect(Math.abs(picked.pos.x)).toBeLessThan(1);
    expect(Math.abs(picked.pos.z)).toBeLessThan(1.2);
    expect(visibility(A, picked.pos, cell)).toBe(1);
  });

  it('films a man lying on his back from above the floor, with his face in view', () => {
    const fallen: Face = { at: new Vector3(0, 0.2, 0), dir: new Vector3(0, 1, 0), up: new Vector3(0, 0, 1) };
    const around = room([box(-5, -1, -5, 5, 0, 5)]);
    const picked = pickSingle({ subject: fallen, size: 0.3 }, around);
    expect(picked.pos.y).toBeGreaterThan(0.3);
    expect(visibility(fallen, picked.pos, around)).toBe(1);
    expect(picked.score).toBeGreaterThan(0.3);
  });

  it('stays on its side of the line between two people', () => {
    for (const side of [1, -1]) {
      const line = { from: A.at, to: B.at, side };
      expect(sideOf(line, pickSingle({ subject: A, size: 0.3, line }, room([])).pos)).toBe(side);
      expect(sideOf(line, pickSingle({ subject: B, size: 0.3, line }, room([])).pos)).toBe(side);
    }
  });

  it('does not shoot a face through the man he is talking to', () => {
    const trunk: Limb = { a: new Vector3(0, 0.9, 1.2), b: new Vector3(0, 1.75, 1.2), radius: 0.25, head: false };
    const people = new Map([[A, []], [B, [trunk]]]);
    const around = room([], people);
    expect(visibility(A, new Vector3(0, 1.6, 2.4), around)).toBe(0);
    expect(visibility(A, pickSingle({ subject: A, size: 0.2 }, around).pos, around)).toBe(1);
  });
});

describe('pickTwo', () => {
  it('holds both faces in the frame', () => {
    const picked = pickTwo({ subjects: [A, B], size: 0.13 }, room([]));
    for (const f of [A, B]) expect(framed(f, picked, 16 / 9)).toBe(true);
    const xs = [A, B].map((f) => project(f.at, picked, 16 / 9).x);
    expect(Math.abs(xs[0] - xs[1])).toBeGreaterThan(0.15);
  });

  it('gives up honestly when a wall stands between the camera and every view', () => {
    const buried = room([box(-0.05, 1.4, -0.05, 0.05, 1.8, 0.3)]);
    expect(pickTwo({ subjects: [A, B], size: 0.13 }, buried).score).toBeLessThan(0.9);
  });
});

describe('segmentDistance', () => {
  it('measures crossing and parallel segments', () => {
    const v = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
    expect(segmentDistance(v(-1, 0, 0), v(1, 0, 0), v(0, -1, 0.5), v(0, 1, 0.5))).toBeCloseTo(0.5);
    expect(segmentDistance(v(0, 0, 0), v(0, 0, 1), v(2, 0, 0), v(2, 0, 1))).toBeCloseTo(2);
    expect(segmentDistance(v(0, 0, 0), v(1, 0, 0), v(3, 0, 0), v(4, 0, 0))).toBeCloseTo(2);
  });
});
