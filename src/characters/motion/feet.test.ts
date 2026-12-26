import { Matrix4, Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Feet } from './feet';

const DT = 1 / 60;
const FLAT = (): number => 0;
const OPEN = (): boolean => false;
const SAME = new Matrix4();
/** Thigh and shin, and how high the ankle and the ball of the foot are over the sole, m. */
const LEG = 0.44;
const ANKLE = 0.08;
const BALL = 0.02;

/** A pair of slightly bent legs standing at rest on y = 0. */
function legs(): { root: Object3D; pelvis: Object3D; feet: Feet; pose: () => void } {
  const root = new Object3D();
  const pelvis = new Object3D();
  pelvis.name = 'pelvis';
  root.add(pelvis);
  const bend = 0.25;
  const all: Array<[Object3D, number]> = [];
  for (const [side, x] of [['l', 0.1], ['r', -0.1]] as const) {
    const [thigh, calf, foot, ball] = ['thigh', 'calf', 'foot', 'ball'].map((name) => {
      const bone = new Object3D();
      bone.name = `${name}_${side}`;
      return bone;
    });
    thigh.position.x = x;
    calf.position.y = -LEG;
    foot.position.y = -LEG;
    ball.position.set(0, BALL - ANKLE, 0.14);
    all.push([thigh, -bend], [calf, 2 * bend], [foot, -bend]);
    pelvis.add(thigh.add(calf.add(foot.add(ball))));
  }
  /** What the clip does each frame, before the feet are planted. */
  const pose = (): void => {
    pelvis.position.y = ANKLE + 2 * LEG * Math.cos(bend);
    for (const [bone, turn] of all) bone.rotation.set(turn, 0, 0);
    root.updateMatrixWorld(true);
  };
  pose();
  return { root, pelvis, feet: Feet.of(root, 0)!, pose };
}

const ankles = (root: Object3D): number[] => ['foot_l', 'foot_r'].map((name) => root.getObjectByName(name)!.getWorldPosition(new Vector3()).y);

describe('Feet', () => {
  it.each([-0.03, 0.02])('stands on the ground when the clip has the body %s m off', (off) => {
    const { root, pelvis, feet, pose } = legs();
    for (let i = 0; i < 60; i++) {
      pose();
      pelvis.position.y += off;
      root.updateMatrixWorld(true);
      feet.plant(DT, FLAT, OPEN, SAME, true, 0);
    }
    root.updateMatrixWorld(true);
    expect(root.getObjectByName('foot_l')!.getWorldPosition(new Vector3()).y).toBeCloseTo(ANKLE, 2);
    expect(root.getObjectByName('foot_r')!.getWorldPosition(new Vector3()).y).toBeCloseTo(ANKLE, 2);
  });

  it.each([
    ['is not pressed into the ground by a move that takes him off his feet', 0, ANKLE],
    ['stays with the clip in the air', -3, ANKLE - 0.08],
  ])('%s', (_, ground, height) => {
    const { root, pelvis, feet, pose } = legs();
    for (let i = 0; i < 30; i++) {
      pose();
      pelvis.position.y -= 0.08;
      root.updateMatrixWorld(true);
      feet.plant(DT, () => ground, OPEN, SAME, false, 3);
    }
    root.updateMatrixWorld(true);
    expect(root.getObjectByName('foot_l')!.getWorldPosition(new Vector3()).y).toBeCloseTo(height, 2);
  });

  it('comes down when he slows to a walk and the clip has both feet in the air', () => {
    const { root, pelvis, feet, pose } = legs();
    for (let i = 0; i < 40; i++) {
      pose();
      pelvis.position.y += 0.08;
      root.updateMatrixWorld(true);
      feet.plant(DT, FLAT, OPEN, SAME, true, 1.5);
    }
    expect(Math.min(...ankles(root))).toBeCloseTo(ANKLE, 2);
  });

  it('steps with one foot and then the other when his stance changes under him, and does not hop', () => {
    const { root, feet, pose } = legs();
    const lower: number[] = [];
    for (let i = 0; i < 90; i++) {
      pose();
      if (i === 20) root.position.z += 0.33;
      root.updateMatrixWorld(true);
      feet.plant(DT, FLAT, OPEN, SAME, true, 0);
      lower.push(Math.min(...ankles(root)) - ANKLE);
    }
    expect(Math.max(...lower)).toBeLessThan(0.045);
    expect(root.getObjectByName('foot_l')!.getWorldPosition(new Vector3()).z).toBeCloseTo(0.33, 2);
    expect(root.getObjectByName('foot_r')!.getWorldPosition(new Vector3()).z).toBeCloseTo(0.33, 2);
  });

  it('sets a foot down once and for all while his pose is still settling', () => {
    const { root, pelvis, feet, pose } = legs();
    const foot = root.getObjectByName('foot_l')!;
    const last = new Vector3();
    let scraped = 0;
    for (let i = 0; i < 60; i++) {
      pose();
      if (i === 20) root.position.z += 0.2;
      pelvis.position.z = Math.min(0.1, Math.max(0, i - 27) * 0.012);
      root.updateMatrixWorld(true);
      feet.plant(DT, FLAT, OPEN, SAME, true, 0);
      const at = foot.getWorldPosition(new Vector3());
      if (i > 0 && Math.max(at.y, last.y) < ANKLE + 0.012) scraped += Math.abs(at.z - last.z);
      last.copy(at);
    }
    expect(last.z).toBeGreaterThan(0.2);
    expect(scraped).toBeLessThan(0.005);
  });

  it('keeps one foot down while the clip sweeps both across the ground at walking pace', () => {
    const { root, feet, pose } = legs();
    for (let i = 0; i < 30; i++) {
      pose();
      feet.plant(DT, FLAT, OPEN, SAME, true, 0);
    }
    const last = [new Vector3(), new Vector3()];
    const balls = ['ball_l', 'ball_r'].map((n) => root.getObjectByName(n)!);
    balls.forEach((b, i) => b.getWorldPosition(last[i]));
    const at = new Vector3();
    const turning = 24;
    let stood = 0;
    for (let i = 0; i < turning; i++) {
      pose();
      root.getObjectByName('pelvis')!.rotation.y = i * 0.12;
      root.updateMatrixWorld(true);
      feet.plant(DT, FLAT, OPEN, SAME, true, 1);
      root.updateMatrixWorld(true);
      const moved = balls.map((b, k) => {
        const by = b.getWorldPosition(at).distanceTo(last[k]);
        last[k].copy(at);
        return by;
      });
      if (Math.min(...moved) < 0.005) stood++;
    }
    // Both move only in the moments one takes over from the other.
    expect(stood / turning).toBeGreaterThan(0.6);
  });

  it('throws a man into a cut: his back foot holds, the front one is down before the blade and stands under him', () => {
    const { root, feet, pose } = legs();
    const ball = (side: string): Vector3 => root.getObjectByName(`ball_${side}`)!.getWorldPosition(new Vector3());
    const frame = (speed: number, lunge?: { z: number; left: number }): void => {
      pose();
      feet.plant(DT, FLAT, OPEN, SAME, true, speed, lunge ? { x: 0, leads: 'right', ...lunge } : null);
      root.updateMatrixWorld(true);
    };
    for (let i = 0; i < 20; i++) frame(0);
    const back = ball('l');
    const [way, frames] = [1.2, 12];
    for (let i = 1; i <= frames; i++) {
      root.position.z = (way * i) / frames;
      frame((way / frames) * 60, { z: way - root.position.z, left: (frames - 2 - i) * DT });
      if (root.position.z < 0.25) expect(ball('l').distanceTo(back)).toBeLessThan(0.02);
      if (i >= frames - 1) expect(ball('r').z).toBeCloseTo(way + 0.14, 1);
    }
    const front = ball('r');
    for (let i = 0; i < 30; i++) {
      frame(0);
      expect(Math.hypot(ball('r').x - front.x, ball('r').z - front.z)).toBeLessThan(0.03);
    }
    expect(ball('l').z).toBeCloseTo(way + 0.14, 1);
    expect(ball('l').y).toBeLessThan(0.05);
  });

  it('steps as a fighter does: a foot that stands stays put while he goes over the ground', () => {
    const { root, feet, pose } = legs();
    const landings: string[] = [];
    feet.stepped = (foot) => landings.push(foot);
    const balls = ['ball_l', 'ball_r'].map((n) => root.getObjectByName(n)!);
    const last = balls.map(() => new Vector3());
    const drifted = [0, 0];
    for (let i = 0; i < 150; i++) {
      pose();
      root.position.x = Math.min(Math.max(0, i - 30), 90) * (1.1 * DT);
      root.updateMatrixWorld(true);
      feet.plant(DT, FLAT, OPEN, SAME, true, i > 30 && i < 120 ? 1.1 : 0, null, true);
      root.updateMatrixWorld(true);
      balls.forEach((ball, k) => {
        const at = ball.getWorldPosition(new Vector3());
        if (i > 0 && Math.max(at.y, last[k].y) < BALL + 0.004) drifted[k] = Math.max(drifted[k], Math.hypot(at.x - last[k].x, at.z - last[k].z));
        last[k].copy(at);
      });
    }
    // Feet that only rode the body would have gone 1.8 cm a picture with it.
    for (const drift of drifted) expect(drift).toBeLessThan(0.004);
    expect(landings.length).toBeGreaterThanOrEqual(6);
    for (const [k, x] of [[0, 0.1], [1, -0.1]]) expect(Math.abs(last[k].x - root.position.x - x)).toBeLessThan(0.18);
  });
});
