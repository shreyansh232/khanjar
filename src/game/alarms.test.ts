import { Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import type { Crowd } from '../ai/crowd';
import type { Guard } from '../ai/guards';
import { events, type GameEvents } from '../core/events';
import type { Player } from '../core/types';
import { Alarms } from './alarms';

type Alert = GameEvents['alert'];

const off: (() => void)[] = [];
afterEach(() => off.splice(0).forEach((stop) => stop()));

/** Headings of a guard east of the body: looking at it, or with his back to it. */
const TOWARD = -Math.PI / 2;
const AWAY = Math.PI / 2;

/** A calm guard east of the body, with or without a clear line to it. */
function guard(clear: boolean, metres = 2, facing = TOWARD): Guard {
  const position = new Vector3(metres, 0, 0);
  return { alive: true, aware: false, position, facing, canSee: () => clear, alert: () => undefined } as unknown as Guard;
}

function killingSeenBy(...guards: Guard[]): Alert[] {
  const heard: Alert[] = [];
  off.push(events.on('alert', (alert) => heard.push(alert)));
  const crowd = { panic: () => undefined } as unknown as Crowd;
  const player = { position: new Vector3() } as unknown as Player;
  new Alarms(guards, crowd, player).killed(new Vector3());
  return heard;
}

describe('Alarms', () => {
  it('tells a witness apart from one who only comes on the body', () => {
    expect(killingSeenBy(guard(true)).map(({ cause, reason }) => ({ cause, reason }))).toEqual([{ cause: 'body', reason: 'killing' }]);
    expect(killingSeenBy(guard(false))).toEqual([]);
  });

  it('wants the killing in front of a guard, unless it is at his back', () => {
    expect(killingSeenBy(guard(true, 10, TOWARD))).toHaveLength(1);
    expect(killingSeenBy(guard(true, 10, AWAY))).toEqual([]);
    expect(killingSeenBy(guard(true, 2, AWAY))).toHaveLength(1);
  });
});
