import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ledgeFaceOf } from '../world/ledges';
import { frameOf, newMove } from './ledgeMoves';
import { bodyPoint, poseAt, wristTarget } from './ledgePose';

const face = ledgeFaceOf('b11', { x: 1, z: 0 })!;
const last = face.rows.length - 1;
const pose = poseAt(last, 0);
const hands = { L: wristTarget(face, pose.grips.L), R: wristTarget(face, pose.grips.R) };
const start = bodyPoint(face, pose);

/** Where the way over the parapet leaves him standing. */
const onRoof = () => at('mantle', 1).feet;

function at(kind: 'mantle' | 'lower', t: number, from = kind === 'lower' ? onRoof() : start) {
  const move = newMove(kind, pose, 'R', 1, from, hands);
  move.t = t;
  return frameOf(face, move);
}

describe('parapet moves', () => {
  it('lowering goes from the roof into a hang', () => {
    expect(at('lower', 0).feet.y).toBeCloseTo(face.top);
    expect(at('lower', 1).feet.distanceTo(start)).toBeLessThan(1e-6);
    expect(at('lower', 1).wrists.L.distanceTo(hands.L)).toBeLessThan(0.02);
    expect(at('lower', 1).share).toMatchObject({ handL: 1, handR: 1 });
  });

  it('lowering begins where he stands and joins the way over the parapet', () => {
    const stood = onRoof().add(new Vector3(-0.2, 0, 0.1));
    expect(at('lower', 0, stood).feet.distanceTo(stood)).toBeLessThan(1e-6);
    expect(at('lower', 0.4, stood).feet.distanceTo(at('lower', 0.4).feet)).toBeLessThan(1e-6);
  });

  it('once he has turned and stepped back, never leaves him on nothing: his limbs hold as much as two would', () => {
    for (let t = 0.45; t <= 1; t += 0.01) {
      const held = Object.values(at('lower', t).share!).reduce((sum, share) => sum + share, 0);
      expect(held, `at ${t.toFixed(2)}`).toBeGreaterThan(1.3);
    }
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
