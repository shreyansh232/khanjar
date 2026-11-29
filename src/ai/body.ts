// Shared Three-side plumbing for NPCs: a character in the scene with a facing,
// de-duplicated animation changes, and collision-aware street movement.
import { Frustum, Matrix4, Sphere, Vector3, type Camera } from 'three';
import type { CollisionWorld } from '../core/collision';
import type { AnimName, Character, CharacterRole, GameContext } from '../core/types';
import { castsShadow, type LodState, lodStep, newLodState } from '../characters/animationLod';
import { distanceXZ, headingTo, turnToward, type P2 } from './geometry';
import { detourWaypoint } from './navigation';
import { stepToward } from './path';

const BODY_RADIUS = 0.3;
const BODY_HEIGHT = 1.8;
const TURN_RATE = 6;
const ARRIVE_DISTANCE = 0.35;
/** Height of the line used to decide if the way ahead is open. */
const KNEE_HEIGHT = 1;
/** How quickly the measured ground speed follows actual movement, 1/s. */
const SPEED_SMOOTHING = 8;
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
  private readonly lastPosition = new Vector3();
  private groundSpeed = 0;
  private readonly lod: LodState;
  private readonly camera: Camera;
  private casting = true;
  /** Set for characters that must animate every frame (fighting guards, the target); the dead always do. */
  priority = false;

  constructor(ctx: GameContext, role: Exclude<CharacterRole, 'player'>, seed: number) {
    this.camera = ctx.camera;
    this.lod = newLodState(seed % 4);
    this.character = ctx.characters.create(role, seed);
    ctx.scene.add(this.character.root);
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

  place(x: number, z: number, facing: number): void {
    this.position.set(x, 0, z);
    this.facing = facing;
    this.anim = null;
    this.living = true;
    this.lastPosition.copy(this.position);
    this.groundSpeed = 0;
  }

  /** Applies facing to the scene graph and advances the character's animation. */
  update(dt: number): void {
    this.character.root.rotation.y = this.facing;
    if (dt > 0) {
      const moved = Math.hypot(this.position.x - this.lastPosition.x, this.position.z - this.lastPosition.z);
      this.groundSpeed += (moved / dt - this.groundSpeed) * Math.min(1, dt * SPEED_SMOOTHING);
      this.character.matchSpeed(this.groundSpeed);
    }
    this.lastPosition.copy(this.position);
    const priority = this.priority || !this.living;
    const distance = this.position.distanceTo(this.camera.position);
    this.updateShadow(distance);
    const due = lodStep(this.lod, dt, {
      distance,
      onScreen: priority || this.onScreen(),
      priority,
    });
    if (due > 0) this.character.update(due);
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

  /** Moves towards `goal` along the streets, sliding along walls. True on arrival. */
  navigate(collision: CollisionWorld, goal: P2, speed: number, dt: number): boolean {
    if (distanceXZ(this.position, goal) <= ARRIVE_DISTANCE) return true;
    const waypoint = this.canWalkStraight(collision, goal) ? goal : detourWaypoint(this.position, goal);
    const next = stepToward(this.position, waypoint, speed * dt);
    const delta = STEP.set(next.x - this.position.x, -0.5 * dt, next.z - this.position.z);
    this.turnTo(headingTo(this.position, waypoint), dt);
    collision.move(this.position, delta, BODY_RADIUS, BODY_HEIGHT);
    return distanceXZ(this.position, goal) <= ARRIVE_DISTANCE;
  }

  private canWalkStraight(collision: CollisionWorld, goal: P2): boolean {
    return collision.lineOfSight(FROM.set(this.position.x, KNEE_HEIGHT, this.position.z), TO.set(goal.x, KNEE_HEIGHT, goal.z));
  }
}
