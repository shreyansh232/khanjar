import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Corpses, noticesBody, type Watchman } from './corpses';

const at = (x: number, z: number, y = 0) => new Vector3(x, y, z);

describe('noticesBody', () => {
  const north = 0;

  it('sees a body ahead within twelve metres, not behind and not beyond', () => {
    expect(noticesBody(at(0, 0), north, at(1, 8))).toBe(true);
    expect(noticesBody(at(0, 0), north, at(1, -8))).toBe(false);
    expect(noticesBody(at(0, 0), north, at(0, 13))).toBe(false);
  });

  it('cannot miss one underfoot, and does not see through a storey', () => {
    expect(noticesBody(at(0, 0), north, at(0.03, -1.5))).toBe(true);
    expect(noticesBody(at(0, 0, 14), north, at(0, 4))).toBe(false);
  });
});

describe('Corpses', () => {
  class Man implements Watchman {
    readonly facing = 0;
    alive = true;
    idle = true;
    goal: Vector3 | null = null;
    constructor(readonly position: Vector3) {}
    canSee(): boolean { return true; }
    investigate(body: Vector3): void { this.goal = body; }
    /** Walks at 2 m/s to whatever he went to see. */
    walk(dt: number): void {
      if (this.goal) this.position.addScaledVector(this.goal.clone().sub(this.position).normalize(), Math.min(2 * dt, this.position.distanceTo(this.goal) - 1));
    }
  }

  function setup(...men: Man[]) {
    const raised: Man[] = [];
    const corpses = new Corpses<Man>((finder) => raised.push(finder));
    const run = (seconds: number): void => {
      for (let t = 0; t < seconds; t += 1 / 60) {
        corpses.update(1 / 60, men);
        for (const man of men) man.walk(1 / 60);
      }
    };
    return { corpses, run, raised };
  }

  it('sends one guard over, who raises the alarm once he has looked', () => {
    const a = new Man(at(0, 0));
    const b = new Man(at(1, 0));
    const { corpses, run, raised } = setup(a, b);
    corpses.add(at(0, 8));
    run(2);
    expect(raised).toHaveLength(0);
    run(10);
    expect(raised).toHaveLength(1);
    expect(raised[0].position.distanceTo(at(0, 8))).toBeLessThanOrEqual(2);
  });

  it('leaves the body for the next man when the finder is cut down on the way', () => {
    const a = new Man(at(0, 0));
    const b = new Man(at(0, 2));
    b.idle = false;
    const { corpses, run, raised } = setup(a, b);
    corpses.add(at(0, 9));
    run(1);
    a.idle = false;
    b.idle = true;
    run(10);
    expect(raised).toEqual([b]);
  });

  it('is found after all when the only witness falls before telling anyone', () => {
    const witness = new Man(at(0, 1));
    const other = new Man(at(0, 0));
    const { corpses, run, raised } = setup(witness, other);
    witness.idle = false;
    corpses.add(at(0, 6), [witness]);
    run(12);
    expect(raised).toHaveLength(0);
    witness.alive = false;
    run(12);
    expect(raised).toEqual([other]);
  });

  it('stays known once a witness has told others, whatever befalls him', () => {
    const witness = new Man(at(0, 1));
    const other = new Man(at(0, 0));
    const { corpses, run, raised } = setup(witness, other);
    witness.idle = false;
    corpses.add(at(0, 6), [witness]);
    corpses.told(witness);
    witness.alive = false;
    run(12);
    expect(raised).toHaveLength(0);
  });

  it('is never found once it has been put away', () => {
    const near = new Man(at(0, 0));
    const { corpses, run, raised } = setup(near);
    const body = at(0, 5);
    corpses.add(body);
    corpses.remove(body);
    run(12);
    expect(raised).toHaveLength(0);
  });

  it('is not found by the far, and is forgotten on restart', () => {
    const far = new Man(at(0, 40));
    const { corpses, run, raised } = setup(far);
    corpses.add(at(0, 5));
    run(2);
    corpses.reset();
    far.position.set(0, 0, 0);
    run(12);
    expect(raised).toHaveLength(0);
  });
});
