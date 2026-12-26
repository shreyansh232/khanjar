import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FightSteps, type FootPlace, STEP } from './fightSteps';

const DT = 1 / 60;
/** A stance: the left foot forward, the right one back and out, m from his root. */
const STANCE = [new Vector3(0.1, 0, 0.27), new Vector3(-0.15, 0, -0.27)] as const;

interface Walked {
  /** Where each foot was at each frame, whether it stood, and where its place in the stance was. */
  frames: Array<Array<{ spot: Vector3; down: boolean; home: Vector3 }>>;
  landings: string[];
}

/** He stands for a moment, then his root goes at `velocity` m/s for `seconds`, then he stands again. */
function walk(velocity: Vector3, seconds: number, rest = 0.5): Walked {
  const steps = new FightSteps();
  const root = new Vector3();
  const out: Walked = { frames: [], landings: [] };
  const speed = velocity.length();
  for (let t = -0.2; t < seconds + rest; t += DT) {
    const moving = t > 0 && t < seconds;
    if (moving) root.addScaledVector(velocity, DT);
    const places = STANCE.map((at): FootPlace => ({ home: at.clone().add(root), shown: at.clone().add(root) }));
    const paws = steps.follow(DT, [places[0], places[1]], moving ? speed : 0, (foot) => out.landings.push(foot));
    out.frames.push(paws.map((paw, i) => ({ spot: paw.spot.clone(), down: paw.through >= 1, home: places[i].home })));
  }
  return out;
}

const WAYS = {
  ahead: new Vector3(0, 0, 1.1), back: new Vector3(0, 0, -1.4), left: new Vector3(1.4, 0, 0), right: new Vector3(-1.9, 0, 0),
  round: new Vector3(0.8, 0, 0.8), charging: new Vector3(0, 0, 2.6),
};

describe('FightSteps', () => {
  it('leaves a standing man’s feet where they are', () => {
    const { frames, landings } = walk(new Vector3(), 1);
    expect(landings).toHaveLength(0);
    for (const [left, right] of frames) {
      expect(left.spot.distanceTo(STANCE[0])).toBe(0);
      expect(right.spot.distanceTo(STANCE[1])).toBe(0);
    }
  });

  it.each(Object.entries(WAYS))('keeps a standing foot on its spot, going %s', (_, velocity) => {
    const { frames } = walk(velocity, 2);
    for (let f = 1; f < frames.length; f++) {
      frames[f].forEach((foot, i) => {
        if (foot.down && frames[f - 1][i].down) expect(foot.spot.distanceTo(frames[f - 1][i].spot)).toBeLessThan(1e-9);
      });
    }
  });

  it.each(Object.entries(WAYS))('steps with the ground he covers and ends in his stance, going %s', (_, velocity) => {
    const { frames, landings } = walk(velocity, 2);
    // Neither foot is ever left far behind its place.
    for (const feet of frames) for (const foot of feet) expect(foot.spot.distanceTo(foot.home)).toBeLessThan(0.55);
    for (const foot of frames.at(-1)!) expect(foot.spot.distanceTo(foot.home)).toBeLessThanOrEqual(STEP.slack + 1e-9);
    expect(landings.filter((foot) => foot === 'left').length).toBeGreaterThan(2);
    expect(landings.filter((foot) => foot === 'right').length).toBeGreaterThan(2);
  });

  it.each(Object.entries(WAYS))('never brings his feet together, nor flings them apart, going %s', (_, velocity) => {
    for (const [left, right] of walk(velocity, 2).frames) {
      expect(left.spot.distanceTo(right.spot)).toBeGreaterThan(0.25);
      expect(left.spot.distanceTo(right.spot)).toBeLessThan(1.05);
    }
  });

  it('moves the foot that leads the way first', () => {
    expect(walk(WAYS.left, 1).landings[0]).toBe('left');
    expect(walk(WAYS.right, 1).landings[0]).toBe('right');
    expect(walk(WAYS.ahead, 1).landings[0]).toBe('left');
    expect(walk(WAYS.back, 1).landings[0]).toBe('right');
  });

  it('has a foot on the ground all the while, at any pace short of a brisk one', () => {
    for (const velocity of [WAYS.ahead, WAYS.back, WAYS.left, WAYS.round]) {
      expect(walk(velocity, 2).frames.filter(([left, right]) => !left.down && !right.down)).toHaveLength(0);
    }
  });

  it('starts again from where the feet are shown after something else has had them', () => {
    const steps = new FightSteps();
    const shown = [new Vector3(1, 0, 1), new Vector3(2, 0, 2)];
    const places = (): [FootPlace, FootPlace] => [
      { home: STANCE[0], shown: shown[0] }, { home: STANCE[1], shown: shown[1] },
    ];
    steps.follow(DT, places(), 0, () => undefined);
    steps.drop();
    shown[0].set(0.4, 0, 0.3);
    shown[1].set(-0.4, 0, -0.3);
    const [left] = steps.follow(DT, places(), 0, () => undefined);
    expect(left.spot.distanceTo(shown[0])).toBeLessThan(0.05);
  });

  it('sends the foot on the side he is thrown out to catch him, lets it stand, then brings it back', () => {
    const steps = new FightSteps();
    const places = STANCE.map((at): FootPlace => ({ home: at, shown: at })) as [FootPlace, FootPlace];
    const run = (seconds: number): void => {
      for (let t = 0; t < seconds; t += DT) steps.follow(DT, places, 0, () => undefined);
    };
    run(DT);
    steps.catch(1, 0, 0.25);
    run(STEP.catching + DT * 2);
    const [left, right] = steps.follow(DT, places, 0, () => undefined);
    expect(left.spot.x).toBeCloseTo(STANCE[0].x + 0.25, 2);
    expect(right.spot.distanceTo(STANCE[1])).toBe(0);
    run(STEP.rests / 2);
    expect(left.spot.x).toBeCloseTo(STANCE[0].x + 0.25, 2);
    run(STEP.rests);
    expect(left.spot.distanceTo(STANCE[0])).toBeLessThan(0.02);
  });
});
