import { BoxGeometry, Line3, Mesh, Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BladeArm } from './bladeArm';
import { TALWAR_IN_HAND } from './template';

/** A right arm held out forward (+Z) from the shoulder at 1.4 m, elbow a little bent, the blade standing up from the fist. */
function arm(): { body: Object3D; hand: Object3D; blade: BladeArm; tip: () => Vector3 } {
  const [root, mid, end, middle, index, pinky] = ['upperarm_r', 'lowerarm_r', 'hand_r', 'middle_01_r', 'index_01_r', 'pinky_01_r'].map((name) => {
    const bone = new Object3D();
    bone.name = name;
    return bone;
  });
  root.position.y = 1.4;
  root.rotation.x = -Math.PI / 2 - 0.4;
  mid.position.y = -0.26;
  mid.rotation.x = 0.8;
  end.position.y = -0.26;
  end.rotation.x = Math.PI / 2 - 0.4;
  middle.position.z = 0.1;
  index.position.set(0, 0.03, 0.1);
  pinky.position.set(0, -0.03, 0.1);
  root.add(mid.add(end.add(middle, index, pinky)));
  const body = new Object3D();
  body.add(root);
  body.updateMatrixWorld(true);
  const blade = BladeArm.of({ root, mid, end })!;
  const tip = (): Vector3 => {
    const along = index.getWorldPosition(new Vector3()).sub(pinky.getWorldPosition(new Vector3())).normalize();
    return middle.getWorldPosition(new Vector3()).addScaledVector(along, 0.8);
  };
  return { body, hand: end, blade, tip };
}

/** The arm with a talwar of 0.8 m in the fist, and how near its blade comes to a point. */
function armed(): ReturnType<typeof arm> & { off: (at: Vector3) => number } {
  const held = arm();
  const sword = new Mesh(new BoxGeometry(0.02, 0.8, 0.02).translate(0, 0.4, 0));
  sword.name = TALWAR_IN_HAND;
  sword.position.z = 0.1;
  held.hand.add(sword);
  const blade = BladeArm.of({ root: held.hand.parent!.parent!, mid: held.hand.parent!, end: held.hand })!;
  const off = (at: Vector3): number => {
    held.body.updateMatrixWorld(true);
    const grip = sword.getWorldPosition(new Vector3());
    const tip = sword.localToWorld(new Vector3(0, 0.8, 0));
    return new Line3(grip, tip).closestPointToPoint(at, true, new Vector3()).distanceTo(at);
  };
  return { ...held, blade, off };
}

/** One frame: the clip puts the arm back, then the cut turns it. */
function frames(body: Object3D, shoulder: Object3D, blade: BladeArm): (at: Vector3, weight: number) => number {
  const clip = shoulder.quaternion.clone();
  return (at, weight) => {
    const before = shoulder.quaternion.clone();
    shoulder.quaternion.copy(clip);
    body.updateMatrixWorld(true);
    blade.seek(body, { at, weight }, 1 / 60);
    return shoulder.quaternion.angleTo(before);
  };
}

describe('BladeArm', () => {
  it('lays the blade on the point of a cut by the whole arm: elbow and grip stay as the clip has them', () => {
    for (const facing of [0, 2]) {
      const { body, hand, blade, off } = armed();
      body.rotation.y = facing;
      body.updateMatrixWorld(true);
      const [elbow, grip] = [hand.parent!.quaternion.clone(), hand.quaternion.clone()];
      const at = body.localToWorld(new Vector3(0.35, 1.75, 0.65));
      expect(off(at)).toBeGreaterThan(0.25);
      blade.seek(body, { at, weight: 1 }, 1 / 60);
      expect(off(at)).toBeLessThan(0.08);
      expect(hand.parent!.quaternion.angleTo(elbow)).toBeCloseTo(0, 6);
      expect(hand.quaternion.angleTo(grip)).toBeCloseTo(0, 6);
    }
  });

  it('is on the point as the cut lands, however far off the swing was a few frames before', () => {
    const { body, hand, blade, off } = armed();
    const shoulder = hand.parent!.parent!;
    const clip = shoulder.quaternion.clone();
    const at = new Vector3(0.35, 1.75, 0.65);
    for (let frame = 0; frame <= 6; frame++) {
      // The swing comes across from his right.
      shoulder.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), -0.2 * (6 - frame)).multiply(clip);
      body.updateMatrixWorld(true);
      blade.seek(body, { at, weight: Math.min(1, 0.2 + frame / 6) }, 1 / 60);
    }
    expect(off(at)).toBeLessThan(0.08);
  });

  it('leaves the arm where the clip has it with no weight on the cut, and with no blade in the hand', () => {
    const { body, hand, blade } = armed();
    const shoulder = hand.parent!.parent!;
    const clip = shoulder.quaternion.clone();
    blade.seek(body, { at: new Vector3(1, 1, 1), weight: 0 }, 1 / 60);
    expect(shoulder.quaternion.angleTo(clip)).toBeCloseTo(0, 6);
    hand.getObjectByName(TALWAR_IN_HAND)!.visible = false;
    blade.seek(body, { at: new Vector3(1, 1, 1), weight: 1 }, 1 / 60);
    expect(shoulder.quaternion.angleTo(clip)).toBeCloseTo(0, 6);
  });

  it('turns no farther than an arm would for a point it cannot meet', () => {
    const { body, hand, blade } = armed();
    const shoulder = hand.parent!.parent!;
    const clip = shoulder.quaternion.clone();
    blade.seek(body, { at: new Vector3(0, 1.4, -1), weight: 1 }, 1 / 60);
    expect(shoulder.quaternion.angleTo(clip)).toBeLessThan(0.91);
  });

  it('lets go of a cut that is broken off over a few frames, not in one', () => {
    const { body, hand, blade } = armed();
    const shoulder = hand.parent!.parent!;
    const clip = shoulder.quaternion.clone();
    const frame = frames(body, shoulder, blade);
    const at = new Vector3(0.35, 1.75, 0.65);
    frame(at, 1);
    for (let i = 0; i < 12; i++) expect(frame(at, 0)).toBeLessThan(0.11);
    expect(shoulder.quaternion.angleTo(clip)).toBeCloseTo(0, 6);
  });

  it('holds the blade where it met another for a moment, then lets go and leaves its own cut be', () => {
    const { body, hand, blade, off } = armed();
    const shoulder = hand.parent!.parent!;
    const clip = shoulder.quaternion.clone();
    const frame = frames(body, shoulder, blade);
    const at = new Vector3(0.35, 1.75, 0.65);
    const itsOwn = new Vector3(-0.6, 1.2, 0.6);
    // A cut of his own is under way when steel meets it.
    frame(itsOwn, 1);
    blade.meet(body, at);
    frame(itsOwn, 1);
    expect(off(at)).toBeLessThan(0.08);
    for (let i = 0; i < 40; i++) frame(itsOwn, 1);
    expect(shoulder.quaternion.angleTo(clip)).toBeCloseTo(0, 6);
  });

  it('is where the blades met at once: the frame they meet on may be posed already', () => {
    const { body, blade, off } = armed();
    const at = new Vector3(0.35, 1.75, 0.65);
    blade.meet(body, at);
    expect(off(at)).toBeLessThan(0.02);
  });

  it('meets a point exactly on a man who is broader than he is deep or tall', () => {
    const { body, blade, off } = armed();
    body.scale.set(1.2, 1, 1.2);
    body.rotation.y = 2;
    body.updateMatrixWorld(true);
    const at = body.localToWorld(new Vector3(-0.3, 1.2, 0.6));
    blade.meet(body, at);
    expect(off(at)).toBeLessThan(0.02);
  });

  it('reaches from his shoulder as far as the near and far ends of the blade he has out', () => {
    const { body, hand, blade } = armed();
    const shoulder = hand.parent!.parent!.getWorldPosition(new Vector3());
    const tip = hand.getObjectByName(TALWAR_IN_HAND)!.localToWorld(new Vector3(0, 0.8, 0));
    const span = blade.span()!;
    expect(span.shoulder.distanceTo(shoulder)).toBeCloseTo(0);
    expect(span.far).toBeGreaterThanOrEqual(tip.distanceTo(shoulder) - 0.01);
    expect(span.near).toBeLessThan(span.far);
    body.updateMatrixWorld(true);
    hand.getObjectByName(TALWAR_IN_HAND)!.visible = false;
    expect(blade.span()).toBeNull();
  });

  it('gives the arm to a new cut of its own, though the blades have only just met', () => {
    const { body, hand, blade, off } = armed();
    const frame = frames(body, hand.parent!.parent!, blade);
    const next = new Vector3(0.35, 1.75, 0.65);
    blade.meet(body, new Vector3(-0.6, 1.2, 0.6));
    frame(next, 0);
    frame(next, 1);
    expect(off(next)).toBeLessThan(0.08);
  });

  it('does not take up again a cut that was met, until the next one', () => {
    const { body, hand, blade } = armed();
    const shoulder = hand.parent!.parent!;
    const clip = shoulder.quaternion.clone();
    const frame = frames(body, shoulder, blade);
    const at = new Vector3(0.35, 1.75, 0.65);
    frame(at, 1);
    blade.drop();
    for (let i = 0; i < 20; i++) frame(at, 1);
    expect(shoulder.quaternion.angleTo(clip)).toBeCloseTo(0, 6);
    frame(at, 0);
    frame(at, 1);
    expect(shoulder.quaternion.angleTo(clip)).toBeGreaterThan(0.2);
  });

  it('turns a drawn sword that hangs across his legs until it points ahead, and leaves an empty hand alone', () => {
    for (const drawn of [true, false]) {
      const body = new Object3D();
      const hand = new Object3D();
      hand.name = 'hand_r';
      hand.position.set(-0.25, 0.8, 0);
      const sword = new Object3D();
      sword.name = TALWAR_IN_HAND;
      sword.visible = drawn;
      const [middle, index, pinky] = ['middle_01_r', 'index_01_r', 'pinky_01_r'].map((name) => {
        const bone = new Object3D();
        bone.name = name;
        return bone;
      });
      middle.position.y = -0.1;
      // The clip's fist points the blade ahead and to his left, across his thighs.
      const across = new Vector3(0.6, -0.2, 0.6).normalize();
      index.position.copy(across).multiplyScalar(0.03);
      pinky.position.copy(across).multiplyScalar(-0.03);
      body.add(hand.add(middle, index, pinky, sword));
      const blade = BladeArm.of({ root: hand, mid: hand, end: hand })!;
      for (let i = 0; i < 90; i++) {
        hand.quaternion.identity();
        body.updateMatrixWorld(true);
        blade.bear(body, true, 1 / 60);
      }
      body.updateMatrixWorld(true);
      const way = index.getWorldPosition(new Vector3()).sub(pinky.getWorldPosition(new Vector3())).normalize();
      if (drawn) expect(way.x).toBeLessThan(0);
      else expect(way.x).toBeCloseTo(across.x, 5);
      expect(way.y).toBeCloseTo(across.y, 5);
    }
  });

  it('swings the arm that carries a drawn sword far less than an empty one', () => {
    const swung = [true, false].map((drawn) => {
      const { body, hand } = arm();
      const sword = new Object3D();
      sword.name = TALWAR_IN_HAND;
      sword.visible = drawn;
      hand.add(sword);
      const shoulder = hand.parent!.parent!;
      const carrying = BladeArm.of({ root: shoulder, mid: hand.parent!, end: hand })!;
      const clip = shoulder.quaternion.clone();
      let furthest = 0;
      for (let i = 0; i < 240; i++) {
        // A walk's swing: a second and a bit to a stride.
        shoulder.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), 0.5 * Math.sin(i / 11)).multiply(clip);
        body.updateMatrixWorld(true);
        carrying.carry(true, 1 / 60);
        if (i > 120) furthest = Math.max(furthest, shoulder.quaternion.angleTo(clip));
      }
      return furthest;
    });
    expect(swung[1]).toBeCloseTo(0.5, 1);
    expect(swung[0]).toBeLessThan(0.3);
  });
});
