import { describe, expect, it } from 'vitest';
import { ResolutionGovernor } from './quality';

/** Frame times of a machine: every so many frames one is late. `late` may depend on the scale the picture is drawn at. */
type Machine = (scale: number, frame: number) => number;

const every = (n: number, late = 33.4): Machine => (_, i) => (i % n === n - 1 ? late : 16.7);

/** Plays for some seconds and answers how often the scale changed. */
function play(g: ResolutionGovernor, machine: Machine, seconds: number): number {
  let changes = 0;
  for (let t = 0, i = 0; t < seconds; i++) {
    const ms = machine(g.scale, i);
    if (g.frame(ms)) changes++;
    t += ms / 1000;
  }
  return changes;
}

describe('ResolutionGovernor', () => {
  it('stays at full resolution while frames are on time', () => {
    const g = new ResolutionGovernor();
    expect(play(g, () => 16.7, 60)).toBe(0);
    expect(g.scale).toBe(1);
  });

  it('gives way when one frame in seven is late, though most are on time, but no further than it must', () => {
    const g = new ResolutionGovernor();
    play(g, (scale, i) => every(scale === 1 ? 7 : 1000)(scale, i), 8);
    expect(g.scale).toBe(0.88);
  });

  it('stays when three frames in a hundred are late', () => {
    const g = new ResolutionGovernor();
    expect(play(g, every(33), 60)).toBe(0);
    expect(g.reach).toBe(1);
  });

  it('ignores a single hitch, long or very long', () => {
    const g = new ResolutionGovernor();
    play(g, () => 16.7, 5);
    g.frame(200);
    g.frame(900);
    expect(play(g, () => 16.7, 5)).toBe(0);
    expect(g.scale).toBe(1);
  });

  it('gives the pixels back when fewer of them did not help, and simplifies the people instead', () => {
    const g = new ResolutionGovernor();
    play(g, every(7), 8);
    expect(g.scale).toBe(1);
    expect(g.reach).toBeLessThan(1);
    play(g, () => 16.7, 60);
    expect(g.reach).toBe(1);
  });

  it('brings a slow machine down two steps at once and keeps going while shorter frames are still late', () => {
    const g = new ResolutionGovernor();
    const slow: Machine = (scale) => 8 + 40 * scale * scale;
    play(g, slow, 3);
    expect(g.scale).toBe(0.76);
    play(g, slow, 10);
    expect(g.scale).toBe(0.65);
  });

  it('climbs back once a hard stretch is over', () => {
    const g = new ResolutionGovernor();
    play(g, (scale, i) => every(scale === 1 ? 5 : 1000)(scale, i), 6);
    expect(g.scale).toBeLessThan(1);
    play(g, () => 16.7, 30);
    expect(g.scale).toBe(1);
  });

  it('is not misled by frame times that swing by themselves', () => {
    const g = new ResolutionGovernor();
    // Pixels cost 10 ms of 22; every other second is 2 ms slower for no reason.
    play(g, (scale, i) => 12 + 10 * scale * scale + (Math.floor(i / 50) % 2 ? 2 : 0), 12);
    expect(g.scale).toBeLessThan(1);
    expect(g.reach).toBe(1);
  });

  it('settles at the border instead of swinging', () => {
    const g = new ResolutionGovernor();
    const border: Machine = (scale, i) => every(scale === 1 ? 8 : 1000)(scale, i);
    play(g, border, 300);
    expect(play(g, border, 300)).toBeLessThanOrEqual(6);
  });
});
