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

  it('keeps a man who is about to fall in the middle, for he looks nowhere', () => {
    const fall = { a: A.at, b: new Vector3(0, 0, 1.5) };
    const picked = pickSingle({ subject: A, size: 0.2 }, { ...room([]), fall });
    expect(project(A.at, picked, 16 / 9).x).toBeCloseTo(0, 5);
  });

  it('looks a man in a helmet in the face, for from the side there is only mail to see', () => {
    const picked = pickSingle({ subject: A, size: 0.3, helmet: true }, room([], new Map([[B, []]])));
    expect(A.dir.angleTo(picked.pos.clone().sub(A.at)) * (180 / Math.PI)).toBeLessThan(38);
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

  it('keeps away from where someone is about to fall', () => {
    const open = pickSingle({ subject: A, size: 0.09 }, room([]));
    const toward = new Vector3(open.pos.x, 0, open.pos.z).setLength(1.5);
    const fall = { a: A.at, b: toward };
    const picked = pickSingle({ subject: A, size: 0.09 }, { ...room([]), berth: 3.5, fall });
    expect(segmentDistance(open.pos, open.pos, fall.a, fall.b)).toBeLessThan(3.5); // the view it would have liked best
    expect(segmentDistance(picked.pos, picked.pos, fall.a, fall.b)).toBeGreaterThanOrEqual(3.5);
    expect(visibility(A, picked.pos, room([]))).toBe(1);
  });

  it('leaves the people beside a face room to move', () => {
    const forearm = (x: number): Limb => ({ a: new Vector3(x, 1.2, 0.5), b: new Vector3(x, 2, 0.5), radius: 0.06, head: false });
    const eye = new Vector3(0, 1.6, 2);
    const near = room([], new Map([[A, []], [B, [forearm(0.13)]]]));
    expect(visibility(A, eye, near)).toBe(1);
    expect(visibility(A, eye, near, 0.05)).toBeLessThan(1);
  });

  it('does not skim the edge of furniture to see a man on the floor', () => {
    const fallen: Face = { at: new Vector3(0, 0.3, 0), dir: new Vector3(0.5, 0.8, 0).normalize(), up: new Vector3(-0.8, 0.5, 0).normalize() };
    const open = pickSingle({ subject: fallen, size: 0.13 }, room([box(-5, -1, -5, 5, 0, 5)]));
    const halfway = fallen.at.clone().lerp(open.pos, 0.5);
    const edge = halfway.y - 0.045; // just under the line from lens to face
    const bed = box(halfway.x - 0.3, 0, halfway.z - 0.3, halfway.x + 0.3, edge, halfway.z + 0.3);
    const around = room([box(-5, -1, -5, 5, 0, 5), bed]);
    const picked = pickSingle({ subject: fallen, size: 0.13 }, around);
    const chin = fallen.at.clone().setY(fallen.at.y - 0.1);
    expect(around.space.clear(open.pos, chin)).toBe(false);
    expect(around.space.clear(picked.pos, chin)).toBe(true);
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

  it('gives a man on his back the picture, not whoever bends over him', () => {
    const fallen: Face = { at: new Vector3(0, 0.3, 0), dir: new Vector3(0.4, 0.8, 0.4).normalize(), up: new Vector3(0.4, 0.4, -0.8).normalize() };
    const over = fallen.at.clone().sub(new Vector3(0.6, 0.95, 0.1)).normalize();
    const bent: Face = { at: new Vector3(0.6, 0.95, 0.1), dir: over, up: new Vector3(-0.6, 0.7, 0).normalize() };
    const picked = pickTwo({ subjects: [fallen, bent], size: 0.13 }, room([box(-5, -1, -5, 5, 0, 5)]));
    const toLens = picked.pos.clone().sub(fallen.at).normalize();
    expect(toLens.dot(fallen.up)).toBeLessThan(0); // from the side of his feet, not over the crown
    for (const f of [fallen, bent]) expect(framed(f, picked, 16 / 9)).toBe(true);
  });

  it('leaves room for both turbans when one man bends over the other', () => {
    const fallen: Face = { at: new Vector3(0, 0.3, 0), dir: new Vector3(0.6, 0.75, 0.25).normalize(), up: new Vector3(0.1, 0.2, -0.97).normalize() };
    const bent: Face = { at: new Vector3(0.5, 0.95, 0.1), dir: new Vector3(-0.55, -0.7, -0.1).normalize(), up: new Vector3(-0.65, 0.7, 0).normalize() };
    const picked = pickTwo({ subjects: [fallen, bent], size: 0.13 }, room([box(-5, -1, -5, 5, 0, 5)]));
    expect(picked.seen).toBeGreaterThanOrEqual(0.8);
    for (const f of [fallen, bent]) {
      const { x, y } = project(f.at.clone().addScaledVector(f.up, 0.2), picked, 16 / 9);
      expect(Math.max(Math.abs(x), Math.abs(y) / 0.78)).toBeLessThan(1);
    }
  });

  it('says how little can be seen when a wall hides one of the two', () => {
    const buried = room([box(-0.4, 1.2, -0.4, 0.4, 2, -0.1), box(-0.4, 1.2, 0.05, 0.4, 2, 0.4), box(-0.4, 1.2, -0.4, -0.2, 2, 0.4), box(0.2, 1.2, -0.4, 0.4, 2, 0.4), box(-0.4, 1.9, -0.4, 0.4, 2, 0.4), box(-0.4, 1.2, -0.4, 0.4, 1.3, 0.4)]);
    expect(pickTwo({ subjects: [A, B], size: 0.13 }, buried).seen).toBeLessThan(0.8);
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
