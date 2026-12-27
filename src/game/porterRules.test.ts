// Who passes for a porter, and what the sentry of the main gate does about a man with a load and a man without one.
import { describe, expect, it } from 'vitest';
import { FORT_PLAN } from '../world/fortPlan';
import { Disguise, GateTalk, gateSpot, KEEP_BACK, LET_GO, offTheWay, PASS_TALK, PORTER, type GateSpot } from './porterRules';

const DT = 0.1;
const FAR = 20;

/** Frame by frame for `seconds`; what was made of him on the last. */
function keep<T>(seconds: number, frame: () => T): T {
  let last = frame();
  for (let t = DT; t < seconds; t += DT) last = frame();
  return last;
}

describe('a man under a load, inside', () => {
  it('is a porter on their way and clear of the guards', () => {
    expect(new Disguise().update(DT, 0.5, FAR)).toBe('porter');
  });

  it('is told before it costs him: near the edge of the way, near a guard', () => {
    const disguise = new Disguise();
    expect(disguise.update(DT, PORTER.warnWay + 0.1, FAR)).toBe('straying');
    expect(disguise.update(DT, 0, PORTER.warnGuard - 0.1)).toBe('crowding');
  });

  it('has two seconds off the way or under a guard’s feet before he is found out, and is a porter again once back', () => {
    for (const [way, guard] of [[PORTER.fromWay + 1, FAR], [0, PORTER.fromGuard - 0.2]]) {
      const disguise = new Disguise();
      expect(keep(PORTER.grace - 0.3, () => disguise.update(DT, way, guard))).not.toBe('found');
      expect(keep(0.6, () => disguise.update(DT, way, guard))).toBe('found');
      expect(disguise.update(DT, 0, FAR)).toBe('porter');
    }
  });

  it('names what is running his time out, and says how much of it is left', () => {
    const disguise = new Disguise();
    expect(disguise.update(DT, PORTER.fromWay + 1, PORTER.warnGuard - 0.1)).toBe('straying');
    keep(PORTER.grace / 2, () => disguise.update(DT, PORTER.fromWay + 1, FAR));
    expect(disguise.left).toBeGreaterThan(0.3);
    expect(disguise.left).toBeLessThan(0.6);
    disguise.update(DT, 0, FAR);
    expect(disguise.left).toBe(1);
  });

  it('once found out stays so until he is clear of the warnings', () => {
    const disguise = new Disguise();
    keep(PORTER.grace + 0.3, () => disguise.update(DT, 0, PORTER.fromGuard - 0.2));
    expect(disguise.update(DT, 0, PORTER.fromGuard + 0.2)).toBe('found');
    expect(disguise.update(DT, PORTER.warnWay + 0.1, FAR)).toBe('found');
    expect(disguise.update(DT, 0, PORTER.warnGuard)).toBe('porter');
  });

  it('does not add up two short strayings', () => {
    const disguise = new Disguise();
    keep(1.5, () => disguise.update(DT, PORTER.fromWay + 1, FAR));
    disguise.update(DT, 0, FAR);
    expect(keep(1.5, () => disguise.update(DT, PORTER.fromWay + 1, FAR))).toBe('straying');
  });

  it('measures the way along the porters’ road from the maidan to the magazine', () => {
    expect(offTheWay({ x: -90, z: 1.5 }, FORT_PLAN.porterRoute)).toBeLessThan(0.5);
    expect(offTheWay({ x: -90, z: -9 }, FORT_PLAN.porterRoute)).toBeGreaterThan(PORTER.fromWay);
  });

  it('lets him go on to the inner gate, round the hall on either side, and lets him look into it', () => {
    const { porterGround } = FORT_PLAN;
    for (const [x, z] of [[-118.5, 7], [-121, 4.5], [-120.5, 0], [-127, 0], [-120.5, -4], [-112, -7], [-102, -4], [-110, 0.8]]) expect(offTheWay({ x, z }, porterGround), `${x},${z}`).toBeLessThan(PORTER.warnWay);
    expect(offTheWay({ x: -112, z: -13 }, porterGround)).toBeGreaterThan(PORTER.fromWay);
    expect(offTheWay({ x: -131, z: 0 }, porterGround)).toBeGreaterThan(PORTER.fromWay);
  });
});

describe('where he is by the main gate', () => {
  it('knows its mouth, its passage, the ground near it and ground well away', () => {
    const at = (x: number, z: number, y = 0): GateSpot => gateSpot({ x, y, z });
    expect([at(-72, 1), at(-76, 1), at(-68, 1), at(-55, 1)]).toEqual(['mouth', 'passage', 'near', 'away']);
  });

  it('takes a man on the wall above it for nobody at the gate', () => {
    expect(gateSpot({ x: -72, y: 14, z: 0 })).toBe('away');
  });
});

describe('the sentry and a porter', () => {
  /** A sentry, and `stand`: so long at `spot` with or without a load; the lines said meanwhile. */
  function sentry() {
    const talk = new GateTalk();
    const said: string[] = [];
    const stand = (seconds: number, spot: GateSpot, loaded: boolean) => keep(seconds, () => {
      const made = talk.update(DT, spot, loaded, true);
      if (talk.line && said.at(-1) !== talk.line.text) said.push(talk.line.text);
      return made;
    });
    return { talk, said, stand };
  }
  const [stop, seal, , asks, eyes] = PASS_TALK;

  it('reads the pass through the story’s lines in order, holds him until the last and lets him go', () => {
    const { talk, said, stand } = sentry();
    stand(LET_GO - 1, 'mouth', true);
    expect([talk.holding, talk.passed]).toEqual([true, false]);
    stand(1.3, 'mouth', true);
    expect(said).toEqual(PASS_TALK.map((l) => l.text));
    expect([talk.holding, talk.passed]).toEqual([false, true]);
  });

  it('puts his hand out, is shown the pass, reads it, then raises his eyes and the view comes in', () => {
    const { talk, stand } = sentry();
    let now = 0;
    const at = (time: number) => {
      stand(time - now, 'mouth', true);
      now = time;
      return talk.beat;
    };
    expect(at(stop.at)).toMatchObject({ halt: true, offer: false, up: 1, near: false });
    expect(at(seal.at + 0.5)).toMatchObject({ halt: false, offer: true, up: 0, near: false });
    expect(at(asks.at + 0.5)).toMatchObject({ offer: true, up: 0, near: true });
    expect(at(eyes.at)).toMatchObject({ offer: true, up: 1, near: true });
    expect(at(LET_GO + 0.3)).toBeNull();
  });

  it('keeps a silence before he names the son, in which he is still held', () => {
    const { talk, stand } = sentry();
    stand(eyes.at - 0.4, 'mouth', true);
    expect([talk.line, talk.holding]).toEqual([null, true]);
    expect(eyes.at - asks.until).toBeCloseTo(1.5);
  });

  it('is left mid-sentence by a man who walks off, and begins again when he comes back', () => {
    const { talk, said, stand } = sentry();
    stand(3, 'mouth', true);
    stand(0.2, 'near', true);
    expect([talk.holding, talk.passed, talk.line]).toEqual([false, false, null]);
    stand(1.2, 'mouth', true);
    expect(said.at(-1)).toBe(stop.text);
  });

  it('does not play it again for a man who comes back with another load', () => {
    const { talk, said, stand } = sentry();
    stand(LET_GO + 3, 'mouth', true);
    said.length = 0;
    stand(3, 'passage', true);
    stand(3, 'near', false);
    expect(talk.passed).toBe(false);
    talk.reset();
    stand(3, 'mouth', true);
    expect([talk.holding, talk.passed, said]).toEqual([false, true, []]);
  });
});

describe('the sentry and a man without a load', () => {
  const talk = () => new GateTalk();

  it('tells him once to keep back and gives him time to turn round', () => {
    const gate = talk();
    expect(keep(2, () => gate.update(DT, 'mouth', false, true))).toBeNull();
    expect([gate.line?.text, gate.waiting]).toEqual([KEEP_BACK, true]);
    keep(1, () => gate.update(DT, 'near', false, true));
    expect(gate.waiting).toBe(true);
  });

  it('raises the cry, once, over one who stays', () => {
    const gate = talk();
    const made: (string | null)[] = [];
    keep(6, () => made.push(gate.update(DT, 'mouth', false, true)));
    expect(made.filter(Boolean)).toEqual(['alarm']);
    expect(made.indexOf('alarm') * DT).toBeGreaterThan(2.9);
  });

  it('raises it at once over one who walks on past him after being told', () => {
    const gate = talk();
    gate.update(DT, 'mouth', false, true);
    expect(gate.update(DT, 'passage', false, true)).toBe('alarm');
  });

  it('reads nothing off a man with a load and no pass: he is told to keep back like any other', () => {
    const gate = talk();
    const made: (string | null)[] = [];
    keep(1, () => made.push(gate.update(DT, 'mouth', true, false)));
    expect([gate.line?.text, gate.holding, gate.passed]).toEqual([KEEP_BACK, false, false]);
    keep(5, () => made.push(gate.update(DT, 'mouth', true, false)));
    expect(made.filter(Boolean)).toEqual(['alarm']);
  });

  it('warns him afresh when he has been right away and comes again', () => {
    const gate = talk();
    keep(2, () => gate.update(DT, 'mouth', false, true));
    gate.update(DT, 'away', false, true);
    expect(keep(2, () => gate.update(DT, 'mouth', false, true))).toBeNull();
  });
});
