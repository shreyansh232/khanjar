// Rai Mukund's clerk of the passes, out in the world. quarry.ts says what he does; this moves his body among people,
// works out what he can see of Arman, and dresses him so that he can be picked out of a crowd.
import { Vector3 } from 'three';
import { Body } from '../ai/body';
import { sees } from '../ai/bystander';
import { chestHeight, detectionRate, inViewCone, sightRamp } from '../ai/detection';
import { distanceXZ, headingTo, wrapAngle, type P2 } from '../ai/geometry';
import { Quarry, QUARRY, type QuarryEvent, type QuarryMode, type Senses } from '../ai/quarry';
import { BODY_SPACE, type Fixed, keepApart, PLAYER_SPACE } from '../ai/separation';
import { wearSatchel } from '../characters/satchel';
import type { GameContext, Player } from '../core/types';
import type { GuardMarkerModel } from '../ui/markers';
import type { Vec2 } from '../world/layout';
import { DYE, seedOf } from './cast';
import { AT_THE_GATE, CLERK_ROAD, COUNTING, SARAI_GATE } from './clerkRoad';

/** White coat, red turban, red bag: nobody at a desk looks like that, and he can be picked out from a roof. */
const LOOKS = seedOf({ person: 'man_jama', coat: DYE.COTTON, turban: DYE.MADDER });
const BAG = 0xb3241b;
const EYE = 1.6;
const FROM = new Vector3();
const TO = new Vector3();

/** Enough to put him back where he was. */
export interface KeshoState {
  readonly leg: number;
  readonly mode: QuarryMode;
  readonly at: Vec2;
  readonly facing: number;
  readonly alive: boolean;
  readonly counting: boolean;
}

export class Kesho {
  readonly body: Body;
  /** He is speaking (his hands say so). */
  speaking = false;
  /** The talk is over: he counts his passes, his back to the way in. */
  counting = false;
  /** His doubt, drawn like a guard's. */
  readonly ring: GuardMarkerModel & { wary: boolean };
  private readonly quarry = new Quarry(CLERK_ROAD);
  private readonly movers: readonly Body[];
  private readonly others: Fixed[];
  private readonly goal = { x: 0, y: 0, z: 0 };
  private readonly senses: Senses;
  private readonly up = new Vector3();
  private sighted = 0;

  /** `around` are those he walks round: the guards, the porters, the people in the street. */
  constructor(private readonly ctx: GameContext, private readonly player: Player, around: readonly { readonly position: Vector3 }[]) {
    this.body = new Body(ctx, 'civilian', LOOKS);
    wearSatchel(this.body.character.root, BAG);
    this.movers = [this.body];
    this.others = [{ position: player.position, space: PLAYER_SPACE }, ...around.map(({ position }) => ({ position, space: BODY_SPACE }))];
    this.ring = { position: this.body.position, state: 'patrol', detection: 0, wary: false };
    this.senses = { at: this.body.position, seen: false, rate: 0, distance: 0, bearing: 0, behind: false, inView: true };
    this.reset();
  }

  get position(): Vector3 { return this.body.position; }
  get alive(): boolean { return this.body.alive; }
  /** Arman knows him: pointed out to him, or struck down and the bag seen. */
  get marked(): boolean { return this.quarry.marked || !this.alive; }
  get arrived(): boolean { return this.quarry.mode === 'arrived'; }
  get aside(): boolean { return this.quarry.mode === 'aside'; }
  get lost(): boolean { return this.quarry.lost; }
  get doubt(): number { return this.alive ? this.quarry.doubt : 0; }
  get waitsAt(): Vec2 { return this.quarry.nextStop; }
  get stopsMade(): number { return this.quarry.stopsMade; }

  pointOut(): void {
    this.quarry.mark();
  }

  isBehind(from: P2): boolean {
    return Math.abs(wrapAngle(headingTo(this.position, from) - this.body.facing)) > (Math.PI * 2) / 3;
  }

  /** Violence at `at`, if he can see it. */
  scare(at: P2 & { y?: number }, radius: number): void {
    if (this.alive && sees(this.ctx, this.position, at, radius)) this.quarry.startle(this.position);
  }

  /** `watching`: somebody is playing (not a scene), so he may notice Arman. */
  update(dt: number, watching: boolean, blended: boolean): QuarryEvent {
    let event: QuarryEvent = null;
    if (this.alive) {
      event = this.quarry.step(dt, this.sense(dt, watching, blended));
      this.move(dt);
      keepApart(this.movers, this.others, dt);
    }
    this.body.update(dt);
    this.ring.state = this.aside ? 'alert' : 'patrol';
    this.ring.detection = this.doubt;
    this.ring.wary = this.alive && (this.quarry.mode === 'warning' || this.quarry.mode === 'looking');
    return event;
  }

  reset(): void {
    this.restore({ leg: 1, mode: 'waiting', at: SARAI_GATE, facing: AT_THE_GATE, alive: true, counting: false });
  }

  snapshot(): KeshoState {
    const { x, z } = this.position;
    return { leg: this.quarry.leg, mode: this.quarry.mode, at: [x, z], facing: this.body.facing, alive: this.alive, counting: this.counting };
  }

  restore({ leg, mode, at, facing, alive, counting }: KeshoState): void {
    this.quarry.restore(leg, mode);
    this.body.place(at[0], at[1], facing);
    this.body.animate('idle');
    this.body.character.lookAt(null);
    if (!alive) this.body.kill();
    this.counting = counting;
    this.speaking = false;
    this.sighted = 0;
  }

  private sense(dt: number, watching: boolean, blended: boolean): Senses {
    const player = this.player.position;
    const distance = distanceXZ(this.position, player);
    const rate = watching ? this.doubtRate(distance, blended) : 0;
    this.sighted = rate > 0 ? this.sighted + dt : Math.max(0, this.sighted - dt * 2);
    const { senses } = this;
    senses.seen = rate > 0;
    senses.rate = rate * sightRamp(this.sighted, distance);
    senses.distance = distance;
    senses.bearing = headingTo(this.position, player);
    senses.behind = Math.abs(wrapAngle(senses.bearing - this.body.facing)) > Math.PI / 2;
    // Only a long way off does it matter whether Arman has him in sight.
    senses.inView = !watching || (distance > QUARRY.lostBeyond || this.lost ? this.inSight() : true);
    return senses;
  }

  /**
   * How fast doubt grows while he looks at Arman: in front of him, near, at street level, and nothing between. A man
   * among people is one of them to him, however near (unlike a guard, who is looking for faces).
   */
  private doubtRate(distance: number, blended: boolean): number {
    const { player } = this;
    if (blended || distance > QUARRY.sight || player.onRoof || player.mode === 'dead') return 0;
    if (!inViewCone(this.position, this.body.facing, player.position)) return 0;
    const rate = detectionRate({ distance, gait: player.gait, mode: player.mode, onRoof: false, blended });
    return rate > 0 && this.inSight() ? rate : 0;
  }

  private inSight(): boolean {
    FROM.copy(this.position).y += EYE;
    TO.copy(this.player.position).y += chestHeight(this.player.gait);
    return this.ctx.collision.lineOfSight(FROM, TO);
  }

  private move(dt: number): void {
    const { goal, speed, face, headUp } = this.quarry.orders;
    if (goal) {
      this.goal.x = goal.x;
      this.goal.z = goal.z;
      this.body.navigate(this.ctx.collision, this.goal, speed, dt);
    } else if (face !== null) {
      this.body.turnTo(this.counting && this.arrived ? COUNTING : face, dt);
    }
    this.body.animate(goal ? 'walk' : this.speaking ? 'talk' : 'idle');
    const { x, y, z } = this.position;
    const { facing } = this.body;
    this.body.character.lookAt(headUp ? this.up.set(x + Math.sin(facing) * 2, y + 3, z + Math.cos(facing) * 2) : null);
  }
}
