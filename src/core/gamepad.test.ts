import { describe, expect, it } from 'vitest';
import { deadzone, readPad, type PadButton } from './gamepad';

const released: PadButton = { pressed: false, value: 0 };
const pressed: PadButton = { pressed: true, value: 1 };

function buttons(...down: number[]): PadButton[] {
  return Array.from({ length: 17 }, (_, i) => (down.includes(i) ? pressed : released));
}

describe('readPad', () => {
  it('maps Xbox buttons onto keyboard codes', () => {
    const { held } = readPad(buttons(0, 2, 9), [0, 0, 0, 0]);
    // Menu both confirms a screen (Enter) and pauses play (KeyP).
    expect([...held].sort()).toEqual(['Enter', 'KeyE', 'KeyP', 'Space']);
  });

  it('maps the fight buttons: Y / D-pad up switch, LB blocks, B breaks guard', () => {
    expect([...readPad(buttons(3), [0, 0, 0, 0]).held]).toEqual(['KeyQ']);
    expect([...readPad(buttons(12), [0, 0, 0, 0]).held]).toEqual(['KeyQ', 'PadUp']);
    expect([...readPad(buttons(4), [0, 0, 0, 0]).held]).toEqual(['KeyF']);
    expect([...readPad(buttons(5), [0, 0, 0, 0]).held]).toEqual(['KeyT']);
    expect([...readPad(buttons(1), [0, 0, 0, 0]).held].sort()).toEqual(['KeyC', 'KeyG']);
  });

  it('treats a half-pulled right trigger as run', () => {
    const pad = buttons();
    pad[7] = { pressed: false, value: 0.6 };
    expect(readPad(pad, [0, 0, 0, 0]).held.has('ShiftLeft')).toBe(true);
  });

  it('reads stick up as forward and right as strafe', () => {
    const { move } = readPad(buttons(), [1, -1, 0, 0]);
    expect(move.forward).toBeGreaterThan(0.6);
    expect(move.strafe).toBeGreaterThan(0.6);
  });
});

describe('deadzone', () => {
  it('ignores small drift and keeps full tilt at 1', () => {
    expect(deadzone(0.1, 0.1)).toEqual([0, 0]);
    expect(Math.hypot(...deadzone(0, 1))).toBeCloseTo(1);
  });
});
