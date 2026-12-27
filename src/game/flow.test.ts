import { describe, expect, it } from 'vitest';
import { FORT_PLAN } from '../world/fortPlan';
import { BUILDINGS } from '../world/layout';
import { LEDGE_FACES } from '../world/ledges';
import { Checkpoints, spotFor, type Checkpoint } from './checkpoint';
import { Eavesdrop } from './eavesdrop';
import type { Optional } from './fortRules';
import { LEADS } from './leads';
import { Lessons, LESSONS, type Moment } from './lessons';
import { goalOf, STEPS, Steps } from './objectives';
import { GATE_FRONT, MAIDAN, OVERLOOK, PIGEON_BASKET, wayInAt } from './places';
import { closing, Ledgerbook, rows } from './record';
import { helped, hearsAfter, Rouse, searchesAt, type Death } from './rouse';

const spawn = { x: 0, y: 0, z: -38 };
const inWard = { x: -100, y: 0, z: 0 };
const atDesk = { x: FORT_PLAN.daftar.desk[0], y: 0, z: FORT_PLAN.daftar.desk[1] };

describe('the steps of the contract', () => {
  const steps = new Steps();
  const done = { overlooked: true, marked: true, atCourt: true, hasPass: true, chasing: false, sacksSeen: false, word: false, deskDone: false, markOut: false };
  const inTheHall = { x: FORT_PLAN.hall.seat[0], y: 0, z: FORT_PLAN.hall.seat[1] };
  const at = (p: typeof spawn, facts: Partial<typeof done> = {}, state: 'stalk' | 'escape' = 'stalk') => steps.update({ state, at: p, ...done, ...facts }).id;
  const before = { marked: false, atCourt: false, hasPass: false };

  it('go forward one by one, and never back', () => {
    expect(at(spawn, { ...before, overlooked: false })).toBe('overlook');
    expect(at({ ...OVERLOOK }, before)).toBe('clerk');
    expect(at(spawn, { ...before, marked: true })).toBe('follow');
    expect(at(spawn, { hasPass: false })).toBe('courtyard');
    expect(at(spawn)).toBe('approach');
    expect(at({ x: -62, y: 0, z: 4 })).toBe('enter');
    expect(at(inWard)).toBe('cart');
    expect(at(inWard, { sacksSeen: true })).toBe('palace');
    expect(at(atDesk)).toBe('strike');
    expect(at(spawn)).toBe('strike');
    expect(at(atDesk, { deskDone: true })).toBe('hall');
    expect(at(spawn)).toBe('hall');
  });
  it('count the desk as done for whoever finds the hall first', () => {
    steps.reset();
    expect(at(inTheHall)).toBe('hall');
    expect(goalOf(STEPS.hall, inTheHall)).toBeNull();
    expect(goalOf(STEPS.hall, atDesk)?.label).toBe('The west rooms');
  });
  it('do not send him to the hall while Mukund is out of it', () => {
    steps.reset();
    const goal = (markOut: boolean) => steps.update({ state: 'stalk', at: atDesk, ...done, deskDone: true, markOut }).goal?.label ?? null;
    expect([goal(true), goal(false)]).toEqual([null, 'The dark hall']);
  });
  it('point to the inner gate once he has the word for it', () => {
    steps.reset();
    const goal = (word: boolean) => steps.update({ state: 'stalk', at: inWard, ...done, sacksSeen: true, word }).goal?.label ?? null;
    expect([goal(false), goal(true)]).toEqual([null, 'The inner gate']);
  });
  it('leave the sacks as a thing he may still do once he is in the palace', () => {
    steps.reset();
    expect(at(inWard)).toBe('cart');
    expect(at(atDesk)).toBe('strike');
    expect(at(inWard)).toBe('strike');
  });
  it('give way to a chase, and take up again where they were', () => {
    steps.reset();
    expect(at(spawn, { hasPass: false })).toBe('courtyard');
    expect(at(spawn, { chasing: true })).toBe('chase');
    expect(at(spawn, { hasPass: false })).toBe('courtyard');
    expect(at(spawn)).toBe('approach');
  });
  it('turn to getting out once he is dead, then to getting home', () => {
    expect(at(atDesk, {}, 'escape')).toBe('getOut');
    expect(at({ ...GATE_FRONT }, {}, 'escape')).toBe('home');
  });
  it('let the overlook be passed by', () => {
    steps.reset();
    expect(at({ x: -40, y: 0, z: 0 }, { ...before, overlooked: false })).toBe('clerk');
  });
  it('say to let the pigeon go from the moment he is on the high roof until it has flown, or he walks on', () => {
    steps.reset();
    const unflown = { ...before, overlooked: false };
    expect(at({ ...OVERLOOK }, unflown)).toBe('pigeon');
    expect(at(spawn, unflown)).toBe('pigeon');
    expect(goalOf(STEPS.pigeon, OVERLOOK)).toEqual({ at: PIGEON_BASKET, label: 'Let the pigeon go' });
    expect(goalOf(STEPS.pigeon, spawn)?.label).toBe('Climb here');
    expect(at({ x: -40, y: 0, z: 0 }, unflown)).toBe('clerk');
  });
  it('lead home by a wall with holds, and over the roofs from there', () => {
    const wall = goalOf(STEPS.home, { x: 15.7, y: 0, z: 34 });
    expect(wall?.label).toBe('Climb here');
    const front = LEDGE_FACES.filter((f) => f.buildingId === 'b25').map((f) => f.normal);
    expect(front).toContainEqual({ x: -1, z: 0 });
    const house = BUILDINGS.find((b) => b.id === 'b25')!;
    expect(wall!.at.x).toBeCloseTo(house.x - house.w / 2, 0);
    expect(Math.abs(wall!.at.z - house.z)).toBeLessThan(house.d / 2);
    expect(goalOf(STEPS.home, { x: 9, y: 6, z: 34 })?.label).toBe('Safehouse');
  });
  it('stay with the clerk until Arman has the pass, wherever he walks', () => {
    steps.reset();
    for (const p of [{ x: -62, y: 0, z: 4 }, inWard, atDesk]) expect(at(p, before)).toBe('clerk');
    expect(Steps.showsMark(steps.update({ state: 'stalk', at: atDesk, ...done, ...before }))).toBe(false);
    expect(at(atDesk)).toBe('strike');
  });
});

describe('overheard leads', () => {
  const beside = (id: string) => {
    const [x, z] = LEADS.find((l) => l.id === id)!.speakers[0].at;
    return { x: x + 3, y: 0, z };
  };
  const listen = (ears: Eavesdrop, at: { x: number; y: number; z: number }, seconds: number, unnoticed = true) => {
    const told: string[] = [];
    for (let t = 0; t < seconds; t += 0.05) {
      const lead = ears.update(0.05, { at, unnoticed });
      if (lead) told.push(lead.id);
    }
    return told;
  };

  it('each tell their secret once to someone who stands and listens', () => {
    for (const lead of LEADS) expect(listen(new Eavesdrop(LEADS), beside(lead.id), 60)).toEqual([lead.id]);
  });
  it('still tell something of a place the pigeon has already found', () => {
    const ears = new Eavesdrop(LEADS);
    ears.reveal('drain');
    expect(ears.overheard('drain')).toBeUndefined();
    expect(listen(ears, beside('drain'), 60)).toEqual(['drain']);
    expect(ears.overheard('drain')?.label).toMatch(/no grating/);
  });
  it('give nothing away to someone who has been noticed, or is out of earshot', () => {
    expect(listen(new Eavesdrop(LEADS), beside('key'), 30, false)).toEqual([]);
    expect(listen(new Eavesdrop(LEADS), spawn, 30)).toEqual([]);
  });
  it('carry from the courtyard to the farthest roof that looks into it', () => {
    const ears = new Eavesdrop(LEADS.filter((l) => l.id === 'court'));
    ears.update(0.05, { at: { x: -28.5, y: 7.4, z: -85.5 }, unnoticed: true });
    expect(ears.hearing?.line.text).toMatch(/Six passes/);
  });
  it('pick up where they were cut short', () => {
    const ears = new Eavesdrop(LEADS);
    listen(ears, beside('key'), 6);
    listen(ears, spawn, 5);
    ears.update(0.05, { at: beside('key'), unnoticed: true });
    expect(LEADS[0].lines.indexOf(ears.hearing!.line)).toBe(1);
  });
});

describe('lessons', () => {
  const moment: Moment = {
    walked: 0, roofRun: 0, blendedFor: 0, climbing: false, onRoof: false, inFight: false, blocked: false, watched: false,
    hunted: false, doubted: false, overhearing: false, whistleHelps: false, whistled: false, strikeReady: false, struck: false, opening: true,
    creeping: false, fleeing: false,
  };
  const store = (known: string[] = []) => ({ load: () => known, save: (ids: readonly string[]) => { known = [...ids]; }, get known() { return known; } });

  it('are taught in order, each gone once done, and never again', () => {
    const kept = store();
    const lessons = new Lessons(kept);
    expect(lessons.update(moment)?.id).toBe('walk');
    expect(lessons.update({ ...moment, walked: 6 })?.id).toBe('blend');
    expect(lessons.update({ ...moment, walked: 6, blendedFor: 2 })?.id).toBe('climb');
    expect(lessons.update({ ...moment, walked: 6, onRoof: true })?.id).toBe('freerun');
    expect(lessons.update({ ...moment, onRoof: true, roofRun: 12 })).toBeNull();
    expect(new Lessons(kept).update(moment)).toBeNull();
  });
  it('say how to climb once more to a man who fell off the roof before he could free-run', () => {
    const kept = store(['walk', 'blend']);
    const lessons = new Lessons(kept);
    expect(lessons.update({ ...moment, onRoof: true })?.id).toBe('freerun');
    expect(lessons.update(moment)?.id).toBe('climb');
    expect(lessons.update({ ...moment, roofRun: 12 })).toBeNull();
    expect(kept.known).toEqual(['walk', 'blend', 'climb', 'freerun']);
  });
  it('put the fight first when blades are out', () => {
    expect(new Lessons(store()).update({ ...moment, inFight: true })?.id).toBe('block');
  });
  it('tell him to run, not to fight, once Rai Mukund is dead, until he has shaken them off', () => {
    const lessons = new Lessons(store(['walk', 'blend', 'climb', 'freerun']));
    const away = { ...moment, opening: false, fleeing: true };
    expect(lessons.update(away)).toBeNull();
    expect(lessons.update({ ...away, hunted: true, inFight: true })?.id).toBe('flee');
    // Falling to them teaches nothing: he is told again.
    expect(lessons.update({ ...away, fleeing: false })).toBeNull();
    expect(lessons.update({ ...away, hunted: true, inFight: true })?.id).toBe('flee');
    lessons.update(away);
    expect(lessons.knows('flee')).toBe(true);
  });
  it('do not count what he never had to do', () => {
    const kept = store();
    new Lessons(kept).update({ ...moment, opening: false });
    expect(kept.known).toEqual([]);
  });
  it('say how to shake off a man’s eye only when he has one on him', () => {
    const lessons = new Lessons(store(['walk', 'blend', 'climb', 'freerun']));
    expect(lessons.update(moment)).toBeNull();
    expect(lessons.update({ ...moment, doubted: true })?.id).toBe('shadow');
    expect(lessons.update(moment)).toBeNull();
    expect(lessons.update({ ...moment, doubted: true })).toBeNull();
  });
  it('say to stay and listen until a talk has been heard out', () => {
    const lessons = new Lessons(store(['walk', 'blend', 'climb', 'freerun']));
    expect(lessons.update({ ...moment, overhearing: true })?.id).toBe('listen');
    expect(lessons.update(moment)).toBeNull();
    expect(lessons.update({ ...moment, overhearing: true })?.id).toBe('listen');
    lessons.learn('listen');
    expect(lessons.update({ ...moment, overhearing: true })).toBeNull();
  });
  it('tell of the whistle where men are in his way, until he has whistled', () => {
    const lessons = new Lessons(store());
    const inWay = { ...moment, opening: false, whistleHelps: true };
    expect(lessons.update(inWay)?.id).toBe('whistle');
    expect(lessons.update({ ...inWay, hunted: true })?.id).toBe('hide');
    expect(lessons.update({ ...inWay, whistled: true })).toBeNull();
    expect(lessons.update(inWay)).toBeNull();
  });
  it('fit on a strip', () => {
    for (const { text } of LESSONS) expect(text.length).toBeLessThan(76);
  });
});

describe('the qila waking', () => {
  const death = (change: Partial<Death> = {}): Death => ({ at: { x: atDesk.x, y: 0, z: atDesk.z }, unseen: false, indoors: true, done: new Set<Optional>(), ...change });
  const palace = { position: { x: -146, z: 12 } };
  const gate = { position: { x: -70.5, z: 5 } };

  it('hears of it from the palace outward, later when nobody saw, and later still at an empty gate', () => {
    expect(hearsAfter(death(), palace, false)).toBeLessThan(3);
    expect(hearsAfter(death(), gate, true)).toBeGreaterThan(8);
    expect(hearsAfter(death({ unseen: true }), palace, false)).toBeGreaterThan(10);
    expect(hearsAfter(death({ done: new Set(['cells']) }), gate, true)).toBeGreaterThan(hearsAfter(death(), gate, true) + 20);
  });
  it('tells everyone exactly once, with the drum going', () => {
    const rouse = new Rouse<typeof gate>();
    rouse.start(death(), [gate, palace], () => false);
    const heard: unknown[] = [];
    let drums = 0;
    for (let t = 0; t < 30; t += 0.1) {
      const { hearers, drum } = rouse.update(0.1);
      heard.push(...hearers);
      drums += Number(drum);
    }
    expect(heard).toEqual([palace, gate]);
    expect(drums).toBeGreaterThanOrEqual(4);
  });
  it('starts at once when somebody comes on the body of a man who died unheard', () => {
    const rouse = new Rouse<typeof palace>();
    rouse.start(death({ unseen: true }), [palace], () => false);
    expect(rouse.update(4).hearers).toEqual([]);
    rouse.found();
    expect(rouse.update(2.6)).toEqual({ hearers: [palace], drum: true });
  });
  it('sends the palace to the body, or to the front door when he has a back one, and holds everyone else where he is', () => {
    const at = (p: { position: { x: number; z: number } }) => ({ ...p.position, y: 0 });
    expect(searchesAt(death(), at(palace))).toEqual(death().at);
    expect(searchesAt(death({ done: new Set(['backDoor']) }), at(palace)).z).toBeLessThan(14);
    expect(searchesAt(death(), at(gate))).toEqual(at(gate));
  });
  it('says what earlier work is worth now', () => {
    expect(helped(death())).toBeNull();
    const helps = [death({ unseen: true }), death({ done: new Set(['cells']) }), death({ done: new Set(['backDoor']) }), death({ done: new Set(['key']) })].map(helped);
    expect(new Set(helps).size).toBe(4);
  });
});

describe('checkpoints', () => {
  const make = (label: string) => ({ label } as Checkpoint);
  it('keep the first quiet moment of a step, and the way out at once', () => {
    const points = new Checkpoints();
    points.update(1, 'cart', false, make);
    points.update(1, 'cart', true, make);
    expect(points.latest).toBeNull();
    points.update(1.5, 'cart', true, make);
    expect(points.latest?.label).toBe('inside the walls');
    points.update(0.1, 'getOut', false, make);
    expect(points.latest?.label).toBe('Mukund’s side');
  });
  it('keep each stop of the man he follows, so a fall does not send him back to the start of the road', () => {
    const points = new Checkpoints();
    const make = (label: string) => ({ label, step: 'follow' } as Checkpoint);
    const stop = (count: number) => ({ count, label: 'Kesho’s last stop' });
    points.update(3, 'follow', true, make);
    expect(points.latest?.label).toBe('the sarai gate');
    points.update(1, 'follow', true, make, stop(1));
    expect(points.latest?.label).toBe('Kesho’s last stop');
    const kept = points.latest;
    points.update(1, 'follow', true, make, stop(1));
    points.update(1, 'follow', true, make, stop(0)); // he has been lost since
    expect(points.latest).toBe(kept);
    points.update(1, 'follow', true, make, stop(2));
    expect(points.latest).not.toBe(kept);
  });
  it('go on from the maidan at one open spot facing the gate, and elsewhere from where he stood', () => {
    const standing = { at: { x: -55, y: 0, z: -6 }, yaw: 1 };
    expect(spotFor('enter', standing)).toEqual({ at: MAIDAN, yaw: -Math.PI / 2 });
    expect(spotFor('palace', standing)).toBe(standing);
  });
});

describe('the record', () => {
  it('knows which way he came in', () => {
    expect(wayInAt({ x: -75, y: 0, z: 1 })).toBe('gate');
    expect(wayInAt({ x: FORT_PLAN.culvert.from[0], y: 0, z: -29 })).toBe('drain');
    expect(wayInAt({ x: FORT_PLAN.postern.x, y: 0, z: 29 })).toBe('postern');
    expect(wayInAt({ x: -90, y: 14, z: 29 })).toBe('wall');
  });
  it('ends on who has the book, and whether they know his face', () => {
    const book = new Ledgerbook();
    expect(closing(true, book.now, new Set(['ledger']))).toMatch(/you have his book/);
    expect(closing(true, book.now, new Set())).toMatch(/the book you left/);
    expect(closing(true, book.now, new Set(['ledger']))).not.toMatch(/your face/);
    book.seen();
    expect(closing(true, book.now, new Set(['ledger']))).toMatch(/your face/);
    expect(closing(false, book.now, new Set(['ledger']))).toMatch(/in the dust/);
    // He can fall in the bazaar or on the maidan as well as inside the walls.
    expect(closing(false, book.now, new Set(['ledger']))).not.toMatch(/fort/);
  });
  it('gives nothing back at a checkpoint but the blood', () => {
    const book = new Ledgerbook();
    book.pass(61);
    const kept = book.now;
    book.killed('guard', 'stealth');
    book.pass(4);
    book.died();
    book.restore(kept);
    expect(book.now).toMatchObject({ guards: 0, deaths: 1, seconds: 65 });
    expect(rows(book.now, { nathuDead: false })).toContainEqual({ label: 'Time', value: '1:05' });
    expect(rows(book.now, { nathuDead: false })[0]).toEqual({ label: 'Seen', value: 'never' });
    expect(rows(book.now, { nathuDead: true })).toContainEqual({ label: 'Nathu, who sold sherbet', value: 'dead' });
  });
});
