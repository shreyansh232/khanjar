// How word spreads: a guard who spots the player shouts to guards in earshot and sight, guards who
// see a body join the hunt, and civilians scatter from bodies and fights.
import type { Vector3 } from 'three';
import type { Crowd } from '../ai/crowd';
import type { Guard } from '../ai/guards';
import { events } from '../core/events';
import type { Player } from '../core/types';
import { KILL_WITNESS_RANGE } from './rules';

/** A shout carries this far to guards with a clear line to the shouter, m. */
export const SHOUT_RANGE = 12;
/** Civilians this close to a killing, or to a running fight, flee. */
const BODY_PANIC_RANGE = 12;
const FIGHT_PANIC_RANGE = 9;
const FIGHT_PANIC_EVERY = 1.5;
const HEAD = 1.6;
/** While hunters stand off from someone out of reach, one of them calls out at most this often, s. */
const CALL_OUT_EVERY = 4;
/** Height on the body a witness must see to notice the killing. */
const BODY_HEIGHT = 0.5;

export class Alarms {
  private sinceFightPanic = 0;
  private sinceCallOut = CALL_OUT_EVERY;

  constructor(private readonly guards: readonly Guard[], private readonly crowd: Crowd, private readonly player: Player) {}

  /** Call after the guards' update: turns what they noticed into shouts, alerts and lost trails. */
  afterGuards(dt: number): void {
    for (const guard of this.guards) {
      if (guard.change === 'spotted') this.shout(guard);
      else if (guard.change === 'lostTrail') events.emit('lostTrail', { at: head(guard.position) });
    }
    this.callOut(dt);
  }

  /** Men who can see him but not reach him point him out now and then. */
  private callOut(dt: number): void {
    this.sinceCallOut += dt;
    if (this.sinceCallOut < CALL_OUT_EVERY) return;
    const caller = this.guards.find((g) => g.watchingAbove);
    if (!caller) return;
    this.sinceCallOut = 0;
    events.emit('shout', { at: head(caller.position) });
  }

  /** Someone was killed at `body`: witnesses hunt the killer, civilians scatter. */
  killed(body: Vector3): void {
    for (const guard of this.guards) {
      if (!guard.alive || guard.aware || guard.position.distanceTo(body) > KILL_WITNESS_RANGE) continue;
      if (!guard.canSee(body, BODY_HEIGHT)) continue;
      guard.alert(this.playerSpot());
      events.emit('alert', { at: head(guard.position), cause: 'body' });
    }
    this.crowd.panic(body, BODY_PANIC_RANGE);
  }

  /** While blades are out, the crowd keeps clearing away from the fight. */
  duringFight(dt: number, fighting: boolean): void {
    this.sinceFightPanic += dt;
    if (!fighting || this.sinceFightPanic < FIGHT_PANIC_EVERY) return;
    this.sinceFightPanic = 0;
    this.crowd.panic(this.player.position, FIGHT_PANIC_RANGE);
  }

  private shout(shouter: Guard): void {
    events.emit('alert', { at: head(shouter.position), cause: 'sight' });
    events.emit('shout', { at: head(shouter.position) });
    for (const guard of this.guards) {
      if (guard === shouter || !guard.alive || guard.aware) continue;
      if (guard.position.distanceTo(shouter.position) > SHOUT_RANGE || !guard.canSee(shouter.position, HEAD)) continue;
      guard.alert(this.playerSpot());
      events.emit('alert', { at: head(guard.position), cause: 'shout' });
    }
  }

  private playerSpot(): { x: number; y: number; z: number } {
    const { x, y, z } = this.player.position;
    return { x, y, z };
  }
}

function head(v: Vector3): { x: number; y: number; z: number } {
  return { x: v.x, y: v.y + HEAD, z: v.z };
}
