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

/** A calm guard two metres off the body who sees, or does not see, what happens there. */
function guard(sees: boolean): Guard {
  return { alive: true, aware: false, position: new Vector3(2, 0, 0), canSee: () => sees, alert: () => undefined } as unknown as Guard;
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
});
