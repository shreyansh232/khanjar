import { describe, expect, it } from 'vitest';
import { CARRY, footfallReach, hearers, Inquiry, INQUIRY, landingReach, WHISTLE_LOOKERS } from './hearing';

const at = { x: 0, y: 0, z: 0 };
const ear = (x: number, y = 0) => ({ position: { x, y, z: 0 } });
const open = () => true;
const walled = () => false;

describe('how far a noise carries', () => {
  it('does not give away a man who walks or creeps', () => {
    expect(footfallReach(1.5)).toBe(0);
    expect(footfallReach(4.8)).toBe(CARRY.running);
  });

  it('is nothing on straw, little for a hop, and far for a hard landing', () => {
    expect(landingReach(20, true)).toBe(0);
    expect(landingReach(4, false)).toBe(0);
    expect(landingReach(8.6, false)).toBe(CARRY.drop);
    expect(landingReach(14, false)).toBe(CARRY.hardLanding);
  });
});

describe('who hears it', () => {
  it('is those within its reach, the two nearest of them', () => {
    const [near, mid, far, out] = [ear(2), ear(-4), ear(6), ear(9)];
    expect(hearers([out, far, mid, near], at, 7, open)).toEqual([near, mid]);
    expect(hearers([out], at, 7, open)).toEqual([]);
  });

  it('is only the nearest when he whistles', () => {
    const [near, mid] = [ear(2), ear(-4)];
    expect(hearers([mid, near], at, CARRY.whistle, open, WHISTLE_LOOKERS)).toEqual([near]);
  });

  it('is half as many metres through a wall', () => {
    expect(hearers([ear(3.4)], at, 7, walled)).toHaveLength(1);
    expect(hearers([ear(3.6)], at, 7, walled)).toEqual([]);
  });

  it('counts the height between: feet on the ground are not heard from a wall walk', () => {
    expect(hearers([ear(1, 14)], at, 7, open)).toEqual([]);
  });
});

describe('a man who has heard something', () => {
  it('turns, walks there, looks about, and is done', () => {
    const inquiry = new Inquiry();
    expect(inquiry.step(INQUIRY.turn / 2, false)).toBe('turn');
    expect(inquiry.step(INQUIRY.turn, false)).toBe('go');
    expect(inquiry.step(1, false)).toBe('go');
    expect(inquiry.step(1, true)).toBe('look');
    expect(inquiry.step(INQUIRY.look, true)).toBe('done');
  });

  it('gives up a walk that goes nowhere', () => {
    const inquiry = new Inquiry();
    inquiry.step(INQUIRY.turn, false);
    expect(inquiry.step(INQUIRY.walk, false)).toBe('look');
  });

  it('follows the noise if it comes again', () => {
    const inquiry = new Inquiry();
    inquiry.step(INQUIRY.turn, false);
    inquiry.step(1, true);
    inquiry.again();
    expect(inquiry.phase).toBe('go');
  });
});
