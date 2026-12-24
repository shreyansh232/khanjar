import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ledgeFaceOf } from '../world/ledges';
import { frameOf, newMove } from './ledgeMoves';
import { mantlePath, PARAPET_GRIP } from './ledgePath';
import { bodyPoint, poseAt, RIG, wristTarget } from './ledgePose';

const face = ledgeFaceOf('b11', { x: 1, z: 0 })!;
const last = face.rows.length - 1;
const pose = poseAt(last, 0);
const hands = { L: wristTarget(face, pose.grips.L), R: wristTarget(face, pose.grips.R) };
const start = bodyPoint(face, pose);
const HANDS = ['L', 'R'] as const;

function at(kind: 'mantle' | 'lower', t: number, from = kind === 'lower' ? mantlePath(face, 0, 1) : start) {
  const move = newMove(kind, pose, 'R', 1, from, hands);
  move.t = t;
  return frameOf(face, move);
}

describe('parapet moves', () => {
  it('pin the whole body, then only the hands, then nothing as the climber gets over', () => {
    expect(at('mantle', 0.2).pin).toBe('all');
    expect(at('mantle', 0.6).pin).toBe('hands');
    expect(at('mantle', 0.9).pin).toBe('none');
  });

  it('lowering goes from the roof into a hang', () => {
    expect(at('lower', 0).feet.y).toBeCloseTo(face.top);
    expect(at('lower', 0).pin).toBe('none');
    expect(at('lower', 1).feet.distanceTo(start)).toBeLessThan(1e-6);
    expect(at('lower', 1).wrists.L.distanceTo(hands.L)).toBeLessThan(0.02);
    expect(at('lower', 1).pin).toBe('all');
  });

  it('lowering begins where he stands and joins the way over the parapet', () => {
    const stood = mantlePath(face, 0, 1).add(new Vector3(-0.2, 0, 0.1));
    expect(at('lower', 0, stood).feet.distanceTo(stood)).toBeLessThan(1e-6);
    expect(at('lower', 0.4, stood).feet.distanceTo(at('lower', 0.4).feet)).toBeLessThan(1e-6);
  });

  it('never leaves him standing on air: a foot stays put until both hands have the parapet, and the other after it', () => {
    const top = face.top + PARAPET_GRIP.rise;
    let handsDown = false;
    for (let t = 0.28; t < 0.7; t += 0.01) {
      const { wrists, soles } = at('lower', t);
      const held = HANDS.every((hand) => Math.abs(wrists[hand].y - top) < 0.03);
      const over = soles!.L!.y > face.top + RIG.ankle + 0.02;
      if (over) expect(held, `hands at ${t.toFixed(2)}`).toBe(true);
      if (over && t < 0.6) expect(soles!.R!.y, `right foot at ${t.toFixed(2)}`).toBeCloseTo(top + RIG.ankle);
      handsDown ||= held;
    }
    expect(handsDown).toBe(true);
  });

  it('only a mantle finishes the climb', () => {
    expect(at('mantle', 1).finished).toBe(true);
    expect(at('lower', 1).finished).toBe(false);
  });
});

describe('leap', () => {
  it('arcs out from the wall and ends on the new hold', () => {
    const to = poseAt(1, 2);
    const move = newMove('leap', to, 'R', 1, bodyPoint(face, poseAt(1, -1)), hands);
    move.swing.set(face.normal.x, 0, face.normal.z).multiplyScalar(0.9);
    move.t = 0.5;
    const mid = frameOf(face, move);
    const out = (p: Vector3) => (p.x - face.origin.x) * face.normal.x + (p.z - face.origin.z) * face.normal.z;
    expect(out(mid.feet)).toBeGreaterThan(out(bodyPoint(face, to)) + 0.8);
    move.t = 1;
    expect(frameOf(face, move).feet.distanceTo(bodyPoint(face, to))).toBeLessThan(1e-6);
  });
});
