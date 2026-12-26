// The archer's half of a guard: tracks the player's movement, and while the player is hunted and visible at
// 6–40 m stands off, draws (the telegraph), aims with lead and looses. Closer than that he backs away.
import { Vector3 } from 'three';
import { leadAim, spread, type V3 } from '../combat/ballistics';
import type { ArrowShot } from '../combat/combatant';
import { RANGED } from '../combat/tuning';
import { events } from '../core/events';
import type { GameContext, Player } from '../core/types';
import { ArcherGear } from './archerGear';
import type { Body } from './body';
import { BowMachine, type BowEvent, type Volley } from './bowman';
import { chestHeight } from './detection';
import { headingTo } from './geometry';

const { archer, arrow } = RANGED;
/** Chest height of the player aimed at, and of the archer's own eye line, m. */
const ARCHER_EYE = 1.5;
/** How quickly the estimate of the player's velocity follows his movement, 1/s. */
const VELOCITY_SMOOTHING = 8;
/** Measured speeds above this are a teleport or a mantle, not running, m/s. */
const MAX_TRACKED_SPEED = 8;
/** How far ahead the back-off goal is set, m. */
const BACK_OFF_GOAL = 3;

export type ArcheryResult = 'shooting' | 'backing' | 'idle';

export class Archery {
  readonly gear: ArcherGear;
  private readonly bow: BowMachine;
  private shot: ArrowShot | null = null;
  private readonly playerVelocity = new Vector3();
  private readonly lastPlayer = new Vector3();
  /** Where his chest is over his feet, as he carries it now, m. */
  private chest = chestHeight('idle');
  private readonly aim = new Vector3();
  /** Replaced in tests for deterministic scatter. */
  rand: () => number = Math.random;

  constructor(
    private readonly ctx: GameContext, private readonly body: Body, id: number, volley: Volley,
    private readonly canSee: (point: Vector3, height: number) => boolean,
  ) {
    this.bow = new BowMachine(volley, id);
    this.gear = new ArcherGear(ctx.scene, body.character);
  }

  get drawing(): boolean { return this.bow.phase === 'draw'; }
  get phase(): string { return this.bow.phase; }

  takeShot(): ArrowShot | null {
    const shot = this.shot;
    this.shot = null;
    return shot;
  }

  reset(): void {
    this.bow.reset();
    this.shot = null;
    this.gear.restore();
  }

  /** Lets the string down: nothing half drawn or loosed is held over. */
  lower(): void {
    this.bow.reset();
    this.shot = null;
  }

  /** Drops the bow beside the fallen archer. */
  fall(): void {
    this.bow.reset();
    this.gear.drop(this.body.position, this.body.facing);
  }

  /** Call every frame after the body has been animated and the archer is not shooting: lowers the bow. */
  carry(): void {
    this.gear.carry(this.body.facing);
  }

  /** One frame of marksmanship; `hunting` is true while the player is hunted and a valid mark. */
  update(dt: number, player: Player, hunting: boolean): ArcheryResult {
    const { position } = this.body;
    this.trackPlayer(player.position, dt);
    const distance = Math.hypot(player.position.x - position.x, player.position.z - position.z);
    this.chest = chestHeight(player.gait);
    const visible = hunting && distance <= archer.maxRange && this.canSee(player.position, this.chest);
    const event = this.bow.step(dt, visible && distance >= archer.minRange);
    if (this.bow.busy) {
      this.pose(player.position, dt);
      this.announce(event, player.position);
      return 'shooting';
    }
    if (visible && distance < archer.minRange) {
      this.backOff(player.position, dt);
      return 'backing';
    }
    return 'idle';
  }

  /** Faces the player and poses the draw along the launch direction. */
  private pose(target: Vector3, dt: number): void {
    const { body } = this;
    body.turnTo(headingTo(body.position, target), dt);
    body.animate('idle');
    const { velocity } = this.solve(this.eye(), target);
    this.aim.set(velocity.x, velocity.y, velocity.z).normalize();
    this.gear.draw(this.aim, this.bow.progress);
  }

  private solve(from: V3, target: Vector3): { velocity: V3 } {
    const mark = { x: target.x, y: target.y + this.chest, z: target.z };
    return leadAim(from, mark, this.playerVelocity, arrow.speed, arrow.gravity, archer.lead);
  }

  private eye(): V3 {
    const { position } = this.body;
    return { x: position.x, y: position.y + ARCHER_EYE, z: position.z };
  }

  private announce(event: BowEvent, target: Vector3): void {
    if (!event) return;
    const tip = this.gear.muzzle();
    if (event === 'start' || event === 'full') {
      events.emit('arrowDraw', { at: { x: tip.x, y: tip.y, z: tip.z }, stage: event, seconds: archer.draw });
    } else if (event === 'loose') {
      const v = spread(this.solve(tip, target).velocity, archer.spread, this.rand(), this.rand());
      this.shot = { from: tip, velocity: new Vector3(v.x, v.y, v.z) };
    }
  }

  /** Too close to shoot, too far to stab: steps away from the player. */
  private backOff(from: Vector3, dt: number): void {
    const { body } = this;
    const away = headingTo(from, body.position);
    const goal = { x: body.position.x + Math.sin(away) * BACK_OFF_GOAL, z: body.position.z + Math.cos(away) * BACK_OFF_GOAL };
    body.dash(this.ctx.collision, goal, archer.backOffSpeed, dt);
    body.animate('walk');
  }

  private trackPlayer(position: Vector3, dt: number): void {
    if (dt <= 0) return;
    const blend = Math.min(1, dt * VELOCITY_SMOOTHING);
    const dx = position.x - this.lastPlayer.x;
    const dz = position.z - this.lastPlayer.z;
    const jump = Math.hypot(dx, dz) / dt > MAX_TRACKED_SPEED;
    this.playerVelocity.x += ((jump ? 0 : dx / dt) - this.playerVelocity.x) * blend;
    this.playerVelocity.z += ((jump ? 0 : dz / dt) - this.playerVelocity.z) * blend;
    this.lastPlayer.copy(position);
  }
}
