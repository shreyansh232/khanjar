// Shared Three-side plumbing for NPCs: a character in the scene with a facing,
// de-duplicated animation changes, and collision-aware street movement.
import { Frustum, Matrix4, Sphere, Vector3, type Camera } from 'three';
import { STEP_HEIGHT, type CollisionWorld } from '../core/collision';
import type { AnimName, Character, CharacterRole, GameContext } from '../core/types';
import { events } from '../core/events';
import { surfaceAt } from '../player/footing';
import { castsShadow, type LodState, lodStep, newLodState } from '../characters/animationLod';
import { distanceXZ, headingTo, turnToward, type P2 } from './geometry';
import { detourWaypoint } from './navigation';
import { stepToward } from './path';

const BODY_RADIUS = 0.3;
const BODY_HEIGHT = 1.8;
const TURN_RATE = 6;
const ARRIVE_DISTANCE = 0.35;
/** Height above the feet of the line used to decide if the way ahead is open. */
const KNEE_HEIGHT = 1;
/** Falling bodies accelerate at this rate, m/s². */
const GRAVITY = 20;
/** Footprint used to look for a drop ahead (small, so a guard can walk right to an edge). */
const EDGE_PROBE = 0.1;
/** Closer to the camera than this, feet are planted on the ground they stand on and heard on it, m. */
const FOOTING_DISTANCE = 16;
/** Scratch vectors for per-frame movement and sight checks. */
const STEP = new Vector3();
const FROM = new Vector3();
const TO = new Vector3();
/** Bounding sphere (about the waist) used to decide whether a character is on screen. */
const BOUNDS = new Sphere(new Vector3(), 1.6);
const VIEW_FRUSTUM = new Frustum();
const VIEW_MATRIX = new Matrix4();
const WAIST_HEIGHT = 0.9;

export class Body {
  readonly character: Character;
  facing = 0;
  private anim: AnimName | null = null;
  private living = true;
  private fallSpeed = 0;
  private readonly lod: LodState;
  private readonly camera: Camera;
  private casting = true;
  private readonly ground: (x: number, z: number, y: number) => number;
  private nearby = false;
  /** Set for characters that must animate every frame (fighting guards, the target); the dead always do. */
  priority = false;

  constructor(ctx: GameContext, role: Exclude<CharacterRole, 'player'>, seed: number) {
    this.camera = ctx.camera;
    this.lod = newLodState(seed % 4);
    this.character = ctx.characters.create(role, seed);
    ctx.scene.add(this.character.root);
    this.ground = (x, z, y) => ctx.collision.groundAt(x, z, y);
    this.character.onFootfall((_, speed) => {
      if (!this.nearby) return;
      const { x, y, z } = this.position;
      events.emit('footstep', { at: { x, y, z }, surface: surfaceAt(ctx.collision, this.position), speed, by: 'npc' });
    });
  }

  get position(): Vector3 {
    return this.character.root.position;
  }

  get alive(): boolean {
    return this.living;
  }

  /** Struck down: plays the death (or `fall`, e.g. thrown back) once and stays down until `place` revives it. */
  kill(fall: AnimName = 'die'): void {
    this.living = false;
    this.animate(fall, true, true);
  }

  /** Switches animation only when it changes (or `restart` asks), so clips are not restarted every frame. */
  animate(name: AnimName, once = false, restart = false): void {
    if (this.anim === name && !restart) return;
    this.anim = name;
    this.character.play(name, { once, fade: 0.25 });
  }

  /** Moves by (dx, dz) through the collision world, e.g. knocked back by a blow. */
  push(collision: CollisionWorld, dx: number, dz: number): void {
    collision.move(this.position, STEP.set(dx, -0.02, dz), BODY_RADIUS, BODY_HEIGHT);
  }

  turnTo(heading: number, dt: number): void {
    this.facing = turnToward(this.facing, heading, TURN_RATE * dt);
  }

  /** Puts the body at (x, z) standing at height `y` (a wall walk, say) — revived, facing `facing`. */
  place(x: number, z: number, facing: number, y = 0): void {
    this.position.set(x, y, z);
    this.fallSpeed = 0;
    this.facing = facing;
    this.anim = null;
    this.living = true;
  }

  /** Applies facing to the scene graph and advances the character's animation. */
  update(dt: number): void {
    this.character.root.rotation.y = this.facing;
    const priority = this.priority || !this.living;
    const distance = this.position.distanceTo(this.camera.position);
    this.updateShadow(distance);
    this.updateFooting(distance);
    const due = lodStep(this.lod, dt, {
      distance,
      onScreen: priority || this.onScreen(),
      priority,
    });
    if (due > 0) this.character.update(due);
  }

  private updateFooting(distance: number): void {
    const nearby = distance < FOOTING_DISTANCE;
    if (nearby === this.nearby) return;
    this.nearby = nearby;
    this.character.standOn(nearby ? this.ground : null);
  }

  private updateShadow(distance: number): void {
    const casting = castsShadow(distance, this.casting);
    if (casting === this.casting) return;
    this.casting = casting;
    this.character.root.traverse((o) => { o.castShadow = casting; });
  }

  private onScreen(): boolean {
    VIEW_FRUSTUM.setFromProjectionMatrix(VIEW_MATRIX.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    BOUNDS.center.copy(this.position).y += WAIST_HEIGHT;
    return VIEW_FRUSTUM.intersectsSphere(BOUNDS);
  }

  /** Walks straight towards `goal` without collision (for clean pre-authored routes). */
  stepAlongRoute(goal: P2, speed: number, dt: number): boolean {
    const next = stepToward(this.position, goal, speed * dt);
    if (distanceXZ(this.position, goal) > 0.01) this.turnTo(headingTo(this.position, goal), dt);
    this.position.x = next.x;
    this.position.z = next.z;
    return next.arrived;
  }

  /** Drops onto whatever is below (a body knocked off a wall walk). */
  fall(collision: CollisionWorld, dt: number): void {
    const { x, y, z } = this.position;
    const floor = collision.groundAt(x, z, y, BODY_RADIUS);
    if (y - floor < 1e-3) {
      this.fallSpeed = 0;
      return;
    }
    this.fallSpeed += GRAVITY * dt;
    this.position.y = Math.max(floor, y - this.fallSpeed * dt);
  }

  /**
   * Moves towards `goal` along the streets, sliding along walls and facing `watch` if given (circling an enemy). Never steps off a drop: a guard on a
   * wall walk stops at its edge rather than walking off. True on arrival.
   */
  navigate(collision: CollisionWorld, goal: P2, speed: number, dt: number, watch?: P2): boolean {
    if (distanceXZ(this.position, goal) <= ARRIVE_DISTANCE) return true;
    const waypoint = this.canWalkStraight(collision, goal) ? goal : detourWaypoint(this.position, goal);
    const next = stepToward(this.position, waypoint, speed * dt);
    this.turnTo(headingTo(this.position, watch ?? waypoint), dt);
    if (this.position.y - collision.groundAt(next.x, next.z, this.position.y, EDGE_PROBE) > STEP_HEIGHT) return false;
    const delta = STEP.set(next.x - this.position.x, -0.5 * dt, next.z - this.position.z);
    collision.move(this.position, delta, BODY_RADIUS, BODY_HEIGHT);
    return distanceXZ(this.position, goal) <= ARRIVE_DISTANCE;
  }

  private canWalkStraight(collision: CollisionWorld, goal: P2): boolean {
    const knee = this.position.y + KNEE_HEIGHT;
    return collision.lineOfSight(FROM.set(this.position.x, knee, this.position.z), TO.set(goal.x, knee, goal.z));
  }
}
