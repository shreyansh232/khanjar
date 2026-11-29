// Shared Three-side plumbing for NPCs: a character in the scene with a facing,
// de-duplicated animation changes, and collision-aware street movement.
import { Vector3 } from 'three';
import type { CollisionWorld } from '../core/collision';
import type { AnimName, Character, GameContext } from '../core/types';
import { distanceXZ, headingTo, turnToward, type P2 } from './geometry';
import { detourWaypoint } from './navigation';
import { stepToward } from './path';

const BODY_RADIUS = 0.3;
const BODY_HEIGHT = 1.8;
const TURN_RATE = 6;
const ARRIVE_DISTANCE = 0.35;
/** Height of the line used to decide if the way ahead is open. */
const KNEE_HEIGHT = 1;

export class Body {
  readonly character: Character;
  facing = 0;
  private anim: AnimName | null = null;
  private living = true;

  constructor(ctx: GameContext, role: 'civilian' | 'guard' | 'target', seed: number) {
    this.character = ctx.characters.create(role, seed);
    ctx.scene.add(this.character.root);
  }

  get position(): Vector3 {
    return this.character.root.position;
  }

  get alive(): boolean {
    return this.living;
  }

  /** Struck down: plays the death once and stays where it fell until `place` revives it. */
  kill(): void {
    this.living = false;
    this.animate('die', true);
  }

  /** Switches animation only when it changes, so clips are not restarted every frame. */
  animate(name: AnimName, once = false): void {
    if (this.anim === name) return;
    this.anim = name;
    this.character.play(name, { once, fade: 0.25 });
  }

  turnTo(heading: number, dt: number): void {
    this.facing = turnToward(this.facing, heading, TURN_RATE * dt);
  }

  place(x: number, z: number, facing: number): void {
    this.position.set(x, 0, z);
    this.facing = facing;
    this.anim = null;
    this.living = true;
  }

  /** Applies facing to the scene graph and advances the character's animation. */
  update(dt: number): void {
    this.character.root.rotation.y = this.facing;
    this.character.update(dt);
  }

  /** Walks straight towards `goal` without collision (for clean pre-authored routes). */
  stepAlongRoute(goal: P2, speed: number, dt: number): boolean {
    const next = stepToward(this.position, goal, speed * dt);
    if (distanceXZ(this.position, goal) > 0.01) this.turnTo(headingTo(this.position, goal), dt);
    this.position.x = next.x;
    this.position.z = next.z;
    return next.arrived;
  }

  /** Moves towards `goal` along the streets, sliding along walls. True on arrival. */
  navigate(collision: CollisionWorld, goal: P2, speed: number, dt: number): boolean {
    if (distanceXZ(this.position, goal) <= ARRIVE_DISTANCE) return true;
    const waypoint = this.canWalkStraight(collision, goal) ? goal : detourWaypoint(this.position, goal);
    const next = stepToward(this.position, waypoint, speed * dt);
    const delta = new Vector3(next.x - this.position.x, -0.5 * dt, next.z - this.position.z);
    this.turnTo(headingTo(this.position, waypoint), dt);
    collision.move(this.position, delta, BODY_RADIUS, BODY_HEIGHT);
    return distanceXZ(this.position, goal) <= ARRIVE_DISTANCE;
  }

  private canWalkStraight(collision: CollisionWorld, goal: P2): boolean {
    const from = new Vector3(this.position.x, KNEE_HEIGHT, this.position.z);
    return collision.lineOfSight(from, new Vector3(goal.x, KNEE_HEIGHT, goal.z));
  }
}
