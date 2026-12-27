// How word spreads: a guard who spots the player shouts to guards in earshot and sight, guards who see a
// killing join the hunt, one who comes on a body later raises a search, and everyone else makes off from both.
import type { Vector3 } from 'three';
import { Corpses } from '../ai/corpses';
import type { Crowd } from '../ai/crowd';
import { inViewCone } from '../ai/detection';
import type { P2 } from '../ai/geometry';
import type { Guard } from '../ai/guards';
import { spottedReason } from '../ai/trail';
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
/** A killing this close is heard, whichever way a guard faces, m. */
const KILL_HEARD = 2.5;

/** Anyone who makes off from violence he can see: porters, prisoners, a clerk. */
export interface Skittish {
  scare(at: P2 & { y?: number }, radius: number): void;
}

export class Alarms {
  private sinceFightPanic = 0;
  private sinceCallOut = CALL_OUT_EVERY;
  private readonly corpses = new Corpses<Guard>((finder, body) => this.bodyFound(finder, body));

  constructor(
    private readonly guards: readonly Guard[], private readonly crowd: Crowd, private readonly player: Player,
    private readonly others: readonly Skittish[] = [],
  ) {}

  /** Violence at `at`: the crowd and everyone else in `radius` of it take fright. */
  scare(at: P2 & { y?: number }, radius: number): void {
    this.crowd.panic(at, radius);
    for (const other of this.others) other.scare(at, radius);
  }

  /** Call after the guards' update: turns what they noticed into shouts, alerts and lost trails. */
  afterGuards(dt: number, restricted: boolean): void {
    for (const guard of this.guards) {
      if (guard.change === 'spotted') this.shout(guard, restricted);
      else if (guard.change === 'lostTrail') events.emit('lostTrail', { at: head(guard.position) });
    }
    this.callOut(dt);
    this.corpses.update(dt, this.guards);
  }

  reset(): void {
    this.corpses.reset();
    this.sinceCallOut = CALL_OUT_EVERY;
    this.sinceFightPanic = 0;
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

  /** Someone was killed at `body`: witnesses hunt the killer, civilians scatter, an unseen body waits to be found. */
  killed(body: Vector3): void {
    const witnesses: Guard[] = [];
    for (const guard of this.guards) {
      if (!guard.alive || guard.aware || guard.position.distanceTo(body) > KILL_WITNESS_RANGE) continue;
      const noticed = guard.position.distanceTo(body) <= KILL_HEARD || inViewCone(guard.position, guard.facing, body);
      if (!noticed || !guard.canSee(body, BODY_HEIGHT)) continue;
      witnesses.push(guard);
      guard.alert(this.playerSpot());
      events.emit('alert', { at: head(guard.position), cause: 'body', reason: 'killing' });
    }
    this.corpses.add(body, witnesses);
    this.scare(body, BODY_PANIC_RANGE);
  }

  /** The body at `at` has been hidden: it will not be found. */
  hidden(at: Vector3): void {
    this.corpses.remove(at);
  }

  /** While blades are out, the crowd keeps clearing away from the fight. */
  duringFight(dt: number, fighting: boolean): void {
    this.sinceFightPanic += dt;
    if (!fighting || this.sinceFightPanic < FIGHT_PANIC_EVERY) return;
    this.sinceFightPanic = 0;
    this.scare(this.player.position, FIGHT_PANIC_RANGE);
  }

  private shout(shouter: Guard, restricted: boolean): void {
    const { mode, gait, onRoof } = this.player;
    const reason = spottedReason({ mode, gait, onRoof, restricted });
    events.emit('alert', { at: head(shouter.position), cause: 'sight', reason });
    events.emit('shout', { at: head(shouter.position) });
    const hearers = this.hearing(shouter);
    if (hearers.length) this.corpses.told(shouter);
    for (const guard of hearers) {
      guard.alert(this.playerSpot());
      events.emit('alert', { at: head(guard.position), cause: 'shout' });
    }
  }

  /** The finder cries out; he and those who hear him search round the body (they do not know where the killer is). */
  private bodyFound(finder: Guard, body: Vector3): void {
    events.emit('alert', { at: head(finder.position), cause: 'body' });
    events.emit('shout', { at: head(finder.position) });
    const { x, y, z } = body;
    for (const guard of [finder, ...this.hearing(finder)]) guard.searchAround({ x, y, z });
    this.scare(body, BODY_PANIC_RANGE);
  }

  /** Living guards, not already hunting, in earshot and sight of `shouter`. */
  private hearing(shouter: Guard): Guard[] {
    return this.guards.filter((g) => g !== shouter && g.alive && !g.aware
      && g.position.distanceTo(shouter.position) <= SHOUT_RANGE && g.canSee(shouter.position, HEAD));
  }

  private playerSpot(): { x: number; y: number; z: number } {
    const { x, y, z } = this.player.position;
    return { x, y, z };
  }
}

function head(v: Vector3): { x: number; y: number; z: number } {
  return { x: v.x, y: v.y + HEAD, z: v.z };
}
