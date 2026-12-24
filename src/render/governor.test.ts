import { describe, expect, it } from 'vitest';
import { ResolutionGovernor } from './governor';

/** A machine: how many of a second's sixty beats are missed, up to thirty, which may depend on the scale the picture is drawn at. */
type Machine = (scale: number, second: number) => number;

/** Plays seconds in which the late frames, two beats long each, are spread out, and returns the scale at the end of each. */
function play(g: ResolutionGovernor, machine: Machine, seconds: number): number[] {
  return Array.from({ length: seconds }, (_, s) => {
    const late = machine(g.scale, s);
    const frames = 60 - late;
    for (let i = 0; i < frames; i++) g.frame(Math.floor((i + 1) * late / frames) > Math.floor(i * late / frames) ? 33.4 : 16.7);
    return g.scale;
  });
}
const changes = (scales: number[]): number => scales.filter((s, i) => i > 0 && s !== scales[i - 1]).length;

/** The fort's fight as measured, late frames a second: one bad second at the start, two in the middle, then a few now and then. */
const FORT = [12, 6, 0, 1, 0, 16, 11, 0, 0, 0, 0, 1, 3, 3, 5, 6, 0, 1, 0, 3, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

describe('ResolutionGovernor', () => {
  it('stays at full resolution while frames are on time, or a few in a hundred are late', () => {
    expect(changes(play(new ResolutionGovernor(), () => 0, 60))).toBe(0);
    expect(changes(play(new ResolutionGovernor(), () => 3, 60))).toBe(0);
  });

  it('sits out one bad second, however bad, and a hitch of any length', () => {
    const g = new ResolutionGovernor();
    expect(changes(play(g, (_, s) => (s % 4 === 3 ? 25 : 0), 60))).toBe(0);
    g.frame(200);
    g.frame(900);
    expect(changes(play(g, () => 0, 5))).toBe(0);
    expect(g.scale).toBe(1);
  });

  it('holds 0.88 or more in the fort, where ten frames a second are late at full size', () => {
    const g = new ResolutionGovernor();
    const scales = play(g, (scale, s) => (scale === 1 ? Math.max(10, FORT[s]) : FORT[s]), FORT.length);
    expect(scales.filter((s) => s < 0.88).length).toBeLessThan(12);
    expect(g.scale).toBeGreaterThanOrEqual(0.88);
    expect(g.reach).toBe(1);
  });

  it('goes down one step at a time and stays three seconds before the next', () => {
    const scales = play(new ResolutionGovernor(), (scale) => (scale > 0.7 ? 12 : 0), 10);
    const [first, second, third] = [0.88, 0.76, 0.65].map((scale) => scales.indexOf(scale));
    expect(first).toBe(1);
    expect(second - first).toBeGreaterThanOrEqual(3);
    expect(third - second).toBeGreaterThanOrEqual(3);
    expect(third).toBeLessThanOrEqual(8);
  });

  it('brings a machine that is far too slow to what it can hold within eight seconds', () => {
    const g = new ResolutionGovernor();
    let seconds = 0;
    for (; seconds < 8;) {
      const ms = 10 + 26 * g.scale * g.scale; // 36 ms at full size, 21 at the smallest
      g.frame(ms);
      seconds += ms / 1000;
    }
    expect(g.scale).toBe(0.65);
    expect(g.reach).toBe(1);
  });

  it('climbs back a step at a time once a hard stretch is over', () => {
    const g = new ResolutionGovernor();
    play(g, () => 25, 6);
    expect(g.scale).toBeLessThan(0.88);
    const scales = play(g, () => 0, 30);
    expect(g.scale).toBe(1);
    expect(scales).toContain(0.88);
  });

  it('goes back to where it held when a step up fails, and tries less and less often', () => {
    const g = new ResolutionGovernor();
    const border: Machine = (scale) => (scale === 1 ? 10 : 1);
    const scales = play(g, border, 300);
    expect(Math.min(...scales)).toBe(0.88);
    expect(changes(scales.slice(150))).toBeLessThanOrEqual(6);
  });

  it('gives the pixels back when fewer of them were no help, and simplifies the people instead', () => {
    const g = new ResolutionGovernor();
    play(g, () => 12, 15);
    expect(g.scale).toBe(1);
    expect(g.reach).toBeLessThan(1);
    play(g, () => 0, 60);
    expect(g.reach).toBe(1);
  });

  it('starts a fight at the size that held in the last one', () => {
    const g = new ResolutionGovernor();
    const fight: Machine = (scale) => (scale > 0.8 ? 12 : 0);
    g.fight(true);
    play(g, fight, 10);
    expect(g.scale).toBe(0.76);
    g.fight(false);
    play(g, () => 0, 40);
    expect(g.scale).toBe(1);
    expect(g.fight(true)).toBe(true);
    expect(g.scale).toBe(0.76);
  });
});
