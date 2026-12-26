// Shared Three-side plumbing for NPCs: a character in the scene with a facing,
// de-duplicated animation changes, and collision-aware street movement.
import { Frustum, Matrix4, Sphere, Vector3, type Camera } from 'three';
import { STEP_HEIGHT, type CollisionWorld } from '../core/collision';
import type { AnimName, Character, CharacterRole, GameContext } from '../core/types';
import { castsShadow, type LodState, lodStep, newLodState } from '../characters/animationLod';
import type { Palette } from '../characters/dye';
import { GroundContact } from '../characters/groundContact';
import { distanceXZ, headingTo, turnToward, type P2 } from './geometry';
import { stepToward } from './path';
import { PathFollower, type Pathfinder, pathfinderFor } from './pathfinder';
import { type Goal, LEVEL_TOLERANCE } from './pathSearch';

const BODY_RADIUS = 0.3;
const BODY_HEIGHT = 1.8;
const TURN_RATE = 6;
const ARRIVE_DISTANCE = 0.35;
/** Falling bodies accelerate at this rate, m/s². */
const GRAVITY = 20;
/** A set-back shorter than this would leave him where he is stuck, m. */
const SET_BACK_AT_LEAST = 0.2;
/** Tolerance on a step's height, so floats cannot turn a step into a drop. */
const STEP_REACH = STEP_HEIGHT + 1e-3;
/** A footprint can hold a body this high over the stair its centre is going down; any more is a real drop. */
const HOP = 1.2;
/** Scratch vector for per-frame movement. */
const STEP = new Vector3();
/** Bounding sphere (about the waist) used to decide whether a character is on screen. */
const BOUNDS = new Sphere(new Vector3(), 1.6);
const VIEW_FRUSTUM = new Frustum();
const VIEW_MATRIX = new Matrix4();
const WAIST_HEIGHT = 0.9;

export class Body {
  /** A plain body in the world is a passer-by; guards and the mark wrap one of their own. */
  readonly bystander = true;
  readonly character: Character;
  facing = 0;
  private anim: AnimName | null = null;
  private living = true;
  private fallSpeed = 0;
  private readonly lod: LodState;
  private readonly camera: Camera;
  private casting = true;
  private readonly path: PathFollower;
  private readonly feet: GroundContact;
  private readonly world: CollisionWorld;
  /** Set for characters that must animate every frame (fighting guards, the target); the dead always do. */
  priority = false;
  /** Moved along his own road by a script (a climb, a leap): nothing pulls him down meanwhile. */
  carried = false;

  constructor(ctx: GameContext, role: Exclude<CharacterRole, 'player'>, seed: number, dyes?: Palette) {
    this.camera = ctx.camera;
    this.world = ctx.collision;
    this.lod = newLodState(seed % 4);
    this.character = ctx.characters.create(role, seed, dyes);
    this.path = new PathFollower(this.character.root.position);
    this.feet = new GroundContact(this.character, ctx.collision);
    ctx.scene.add(this.character.root);
  }

  get position(): Vector3 {
    return this.character.root.position;
  }

  get alive(): boolean {
    return this.living;
  }

  /** The goal being walked to cannot be reached: the body waits as near as it can get. */
  get unreachable(): boolean {
    return this.path.unreachable;
  }

  /** Struck down: plays the death (or `fall`, e.g. thrown back) once and stays down until `place` revives it. */
  kill(fall: AnimName = 'die'): void {
    this.living = false;
    this.animate(fall, true, true);
  }

  /** Rocks him the way of a blow (unit `push`, ground plane); a dying man falls that way. */
  flinch(push: P2, force: number): void {
    this.character.flinch(push, force);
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

  /** Gives way to another body: through the world, but never where he would not walk. */
  nudge(dx: number, dz: number): void {
    pathfinderFor(this.world).grid.refresh();
    if (!this.forbids(this.world, { x: this.position.x + dx, z: this.position.z + dz })) this.push(this.world, dx, dz);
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
    this.carried = false;
    this.path.reset();
  }

  /** Once a frame: brings him down if nothing holds him, applies facing and advances the character's animation. */
  update(dt: number): void {
    // Whoever ran off a step or a ledge would hang there and walk on the air.
    if (!this.carried) this.fall(this.world, dt);
    this.character.root.rotation.y = this.facing;
    const priority = this.priority || !this.living;
    const distance = this.position.distanceTo(this.camera.position);
    this.updateShadow(distance);
    this.feet.update(distance);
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

  /** Walks to `goal`, round walls and up and down stairs (see pathfinder.ts), facing `watch` if given. True on arrival. */
  navigate(collision: CollisionWorld, goal: Goal, speed: number, dt: number, watch?: P2): boolean {
    if (this.arrived(goal)) return true;
    const finder = pathfinderFor(collision);
    const next = this.path.steer(finder, goal, dt);
    if (next) {
      const { x, z } = this.position;
      this.dash(collision, next, speed, dt, watch);
      const held = Math.hypot(this.position.x - x, this.position.z - z) < speed * dt * 0.1;
      if (this.path.balked(held, dt)) this.setBack(collision, finder);
    }
    return this.arrived(goal);
  }

  /** Stuck where the planner sees no obstacle: moves him to a cell beside him, to plan afresh from there. */
  private setBack(collision: CollisionWorld, finder: Pathfinder): void {
    finder.balks++;
    const cell = finder.grid.near(finder.grid.settle(this.position), true)
      .find((c) => distanceXZ(c, this.position) > SET_BACK_AT_LEAST);
    if (cell) this.push(collision, cell.x - this.position.x, cell.z - this.position.z);
  }

  /**
   * One step straight towards `goal`, sliding along walls and edges and never off a drop (a guard on a wall walk
   * stops at its edge). For short moves and blind flight, where a search would be wasted.
   */
  dash(collision: CollisionWorld, goal: P2, speed: number, dt: number, watch: P2 = goal): void {
    pathfinderFor(collision).grid.refresh();
    const next = stepToward(this.position, goal, speed * dt);
    this.turnTo(headingTo(this.position, watch), dt);
    const { x, z } = this.position;
    let to: P2 = next;
    if (this.forbids(collision, to)) to = { x: next.x, z };
    if (this.forbids(collision, to)) to = { x, z: next.z };
    if (this.forbids(collision, to)) return;
    collision.move(this.position, STEP.set(to.x - x, -0.5 * dt, to.z - z), BODY_RADIUS, BODY_HEIGHT);
  }

  /** Somewhere his own legs may not take him: off an edge, or up the side of a stair. */
  private forbids(collision: CollisionWorld, next: P2): boolean {
    return this.dropsAt(collision, next) || pathfinderFor(collision).grid.creeps(next.x, next.z, this.position.y);
  }

  private dropsAt(collision: CollisionWorld, next: P2): boolean {
    const { x, y, z } = this.position;
    const { grid } = pathfinderFor(collision);
    const ahead = grid.footing(next.x, next.z, y);
    if (y - ahead <= STEP_REACH) return false;
    // Still held up by the lip he is leaving: fine while the ground under his centre only goes down a step at a time.
    return y - ahead > HOP || grid.footing(x, z, y) - ahead > STEP_REACH;
  }

  private arrived(goal: Goal): boolean {
    return distanceXZ(this.position, goal) <= ARRIVE_DISTANCE
      && (goal.y === undefined || Math.abs(goal.y - this.position.y) <= LEVEL_TOLERANCE);
  }
}
