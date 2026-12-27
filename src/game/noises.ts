// What the men of the fort hear: his running feet, a hard landing, a knife striking stone, and his whistle. The
// nearest who hear it turn, go to look, and come back. A noise never raises the alarm by itself.
import { Vector3 } from 'three';
import type { Guard } from '../ai/guards';
import { CARRY, footfallReach, hearers, landingReach, LOOKERS, type Point, WHISTLE_LOOKERS } from '../ai/hearing';
import { events } from '../core/events';
import type { GameContext, Player } from '../core/types';
import { NoiseRing } from '../ui/noiseRing';
import { Speech, type Spoken } from './speech';

export const WHISTLE_KEY = 'KeyX';
/** Before he can whistle again, s. */
const BREATH = 1.5;
/** A guard this near can be heard muttering, m. */
const EARSHOT = 18;
/** With nobody this near, there is nothing to show a ring about, m. */
const COMPANY = 30;
const WHO: Spoken = { who: 'Guard', text: 'Who is there?' };
const NOTHING: Spoken = { who: 'Guard', text: 'Nothing. I am too old for this.' };

export class Noises {
  private readonly ring: NoiseRing;
  private readonly speech = new Speech();
  /** Those who have gone to look, until they come away. */
  private readonly seeking = new Set<Guard>();
  private readonly spot = new Vector3();
  private live = false;
  /** He has whistled at least once. */
  whistled = false;
  private breath = 0;

  constructor(private readonly ctx: GameContext, private readonly player: Player, private readonly guards: readonly Guard[]) {
    this.ring = new NoiseRing(ctx.scene);
    events.on('footstep', ({ at, speed, by }) => { if (by === 'player') this.make(at, footfallReach(speed)); });
    events.on('land', ({ at, speed, cushion }) => this.make(at, landingReach(speed, cushion === 'soft')));
    events.on('knifeHit', ({ at, target }) => { if (target === 'wall' || target === 'ground') this.make(at, CARRY.blade); });
  }

  get saying(): Spoken | null { return this.speech.saying; }

  reset(): void {
    this.seeking.clear();
    this.speech.hush();
    this.breath = 0;
  }

  /** `from`: where a whistle of his comes from, which is not always where he is. */
  update(dt: number, live: boolean, from: Point): void {
    this.live = live;
    this.breath = Math.max(0, this.breath - dt);
    if (live && this.breath === 0 && this.player.mode !== 'dead' && this.ctx.input.wasPressed(WHISTLE_KEY)) this.whistle(from);
    this.comeAway();
    this.speech.update(dt);
    this.ring.update(dt);
  }

  private whistle(from: Point): void {
    this.breath = BREATH;
    this.whistled = true;
    events.emit('sceneCue', { sound: 'whistle', at: { x: from.x, y: from.y + 1.5, z: from.z } });
    this.ring.show(from, CARRY.whistle);
    this.make(from, CARRY.whistle, WHISTLE_LOOKERS);
  }

  private make(at: Point, reach: number, lookers = LOOKERS): void {
    if (!this.live || reach === 0) return;
    const ears = this.guards.filter((g) => g.listening);
    if (!ears.some((g) => this.within(g, COMPANY))) return;
    this.ring.show(at, reach);
    this.spot.set(at.x, at.y, at.z);
    for (const guard of hearers(ears, at, reach, (g) => g.canSee(this.spot, 0.4), lookers)) {
      guard.hear({ x: at.x, y: at.y, z: at.z });
      if (!this.seeking.has(guard)) this.mutter(guard, WHO);
      this.seeking.add(guard);
    }
  }

  private comeAway(): void {
    for (const guard of this.seeking) {
      if (guard.alive && guard.heeding) continue;
      this.seeking.delete(guard);
      // One who found what he was looking for has other things to say.
      if (guard.idle) this.mutter(guard, NOTHING);
    }
  }

  private mutter(guard: Guard, line: Spoken): void {
    if (!this.speech.busy && this.within(guard, EARSHOT)) this.speech.say([line]);
  }

  private within(guard: Guard, metres: number): boolean {
    return guard.position.distanceTo(this.player.position) <= metres;
  }
}
