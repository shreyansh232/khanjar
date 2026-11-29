// Arman: third-person controller. Camera-relative movement, jumping, free-running
// (hold run + jump: scramble up walls, vault low obstacles, leap off roof edges),
// ledge grabs from the air, climbing, the stab and the leap strike.
import { Vector3 } from 'three';
import type { Collider } from '../core/collision';
import type { AnimName, Character, Gait, GameContext, Player, PlayerMode } from '../core/types';
import { type Action, leapStrike, ROLL_IMPACT, roll, stab, vault } from './actions';
import { SpringArmCamera } from './camera';
import { ClimbState } from './climbState';
import { CLIMB, isRoof, pushesInto, surfaceUnder, wallNormal } from './climb';
import { routeNear } from '../world/climbRoutes';
import {
  MOVE, type Vec2, approachVec, gaitFor, gaitOfSpeed, inputDirection, locomotionAnim, speedFor, turnToward, yawOf,
} from './locomotion';
import { edgeAhead, PARKOUR, vaultLanding, wallAhead } from './parkour';

const RADIUS = 0.3;
const HEIGHT = 1.75;
/** Input pointing away from the wall beyond these cosines stops climbing / lets go. */
const CLIMB_PUSH_IN = 0.3;
const CLIMB_PULL_AWAY = 0.6;
/** A jump pressed this long before touching a climb route still grabs it, s. */
const GRAB_BUFFER = 0.35;
/** How fast the camera swings behind a climber, rad/s. */
const CLIMB_CAMERA_TURN = 3;

export function createPlayer(ctx: GameContext, spawn: Vector3): Player {
  return new PlayerController(ctx, spawn);
}

class PlayerController implements Player {
  readonly character: Character;
  readonly position: Vector3;
  yaw = 0;
  private currentMode: PlayerMode = 'ground';
  private currentGait: Gait = 'idle';
  private standingOnRoof = false;
  private readonly velocity = new Vector3();
  private readonly camera: SpringArmCamera;
  private readonly climb: ClimbState;
  private lastWall: Collider | null = null;
  private airTime = 0;
  private action: Action | null = null;
  private anim: AnimName = 'idle';
  /** Seconds since jump was last pressed; a press just before reaching a wall still grabs it. */
  private sinceJumpPress = Infinity;

  constructor(private readonly ctx: GameContext, spawn: Vector3) {
    this.character = ctx.characters.create('player', 0);
    ctx.scene.add(this.character.root);
    this.position = spawn.clone();
    this.camera = new SpringArmCamera(ctx.camera, ctx.collision.colliders, this.yaw);
    this.camera.snap(this.position);
    this.climb = new ClimbState(RADIUS);
    this.syncCharacter();
  }

  get mode(): PlayerMode { return this.currentMode; }
  get gait(): Gait { return this.currentGait; }
  get onRoof(): boolean { return this.standingOnRoof; }

  performStab(onHit: () => void): void {
    this.startAction(stab(onHit));
  }

  performLeapStrike(at: Vector3, onHit: () => void): void {
    const away = Math.hypot(at.x - this.position.x, at.z - this.position.z) || 1;
    const short = Math.min(0.45, away);
    const to = {
      x: at.x - ((at.x - this.position.x) / away) * short,
      y: at.y,
      z: at.z - ((at.z - this.position.z) / away) * short,
    };
    this.yaw = yawOf(at.x - this.position.x, at.z - this.position.z);
    this.startAction(leapStrike(this.position.clone(), to, onHit));
  }

  kill(): void {
    if (this.currentMode === 'dead') return;
    this.currentMode = 'dead';
    this.climb.release();
    this.action = null;
    this.currentGait = 'idle';
    this.velocity.set(0, Math.min(this.velocity.y, 0), 0);
    this.setAnim('die', { once: true, fade: 0.15 });
  }

  teleport(x: number, y: number, z: number, yaw?: number): void {
    this.position.set(x, y, z);
    if (yaw !== undefined) {
      this.yaw = yaw;
      this.camera.yaw = yaw;
    }
    this.velocity.set(0, 0, 0);
    this.currentMode = 'ground';
    this.currentGait = 'idle';
    this.climb.release();
    this.action = null;
    this.lastWall = null;
    this.standingOnRoof = isRoof(surfaceUnder(this.ctx.collision.colliders, this.position, RADIUS));
    this.camera.snap(this.position);
    this.setAnim('idle', { fade: 0 });
    this.syncCharacter();
  }

  update(dt: number): void {
    const { input } = this.ctx;
    if (this.currentMode !== 'dead') this.camera.look(input);
    this.climb.tick(dt);
    this.sinceJumpPress = input.wasPressed('Space') ? 0 : this.sinceJumpPress + dt;
    if (this.currentMode === 'climb') {
      // Swing the camera round behind the climber so it hangs off the wall, not along it.
      this.camera.yaw = turnToward(this.camera.yaw, this.yaw, CLIMB_CAMERA_TURN * dt);
      this.updateClimb(dt);
    }
    else if (this.currentMode === 'action') this.updateAction(dt);
    else if (this.currentMode === 'dead') this.integrate(dt, { x: 0, z: 0 }, 0);
    else this.updateMove(dt);

    if (this.currentMode === 'ground' || this.currentMode === 'air') {
      this.setAnim(locomotionAnim(this.currentMode, this.currentGait, this.velocity.y, this.airTime));
    }
    this.character.matchSpeed(Math.hypot(this.velocity.x, this.velocity.z));
    this.syncCharacter();
    this.character.update(dt);
    this.camera.update(dt, this.position, this.currentGait === 'run');
  }

  private updateMove(dt: number): void {
    const { input } = this.ctx;
    const { forward, strafe } = input.moveAxes();
    const dir = inputDirection(this.camera.yaw, forward, strafe);
    const moving = dir.x !== 0 || dir.z !== 0;
    const running = moving && (input.isDown('ShiftLeft') || input.isDown('ShiftRight'));
    const freeRun = running && input.isDown('Space');
    const wanted = gaitFor(moving, running);
    if (moving) this.yaw = turnToward(this.yaw, yawOf(dir.x, dir.z), MOVE.turnRate * dt);

    if (moving && this.tryGrab(dir, freeRun)) return;
    const grounded = this.currentMode === 'ground';
    if (grounded && running && this.tryVault(dir)) return;
    if (grounded && freeRun && this.standingOnRoof && this.atEdge(dir)) this.leap(dir);
    else if (input.wasPressed('Space') && this.airTime < MOVE.coyoteTime && this.velocity.y <= 0) this.jump();

    // Partial stick tilt walks slower; the animation follows the resulting speed.
    const tilt = Math.min(1, Math.hypot(forward, strafe));
    const speed = speedFor(wanted) * (wanted === 'walk' ? Math.max(0.4, tilt) : 1);
    const accel = this.currentMode === 'air' ? MOVE.airAccel : moving ? MOVE.accel : MOVE.brake;
    this.integrate(dt, { x: dir.x * speed, z: dir.z * speed }, accel);
    this.currentGait = gaitOfSpeed(Math.hypot(this.velocity.x, this.velocity.z));
  }

  /**
   * Grabs a climb route (only walls with handholds can be climbed): on contact when Space is
   * pressed or held, automatically when airborne (a ledge grab), and a step early while
   * free-running so the runner goes straight up.
   */
  private tryGrab(dir: Vec2, freeRun: boolean): boolean {
    const { input, collision } = this.ctx;
    const wall = this.lastWall?.climbable ? this.lastWall
      : freeRun ? wallAhead(collision.colliders, this.position, dir, RADIUS) : null;
    if (!wall?.tag || !this.climb.canGrab()) return false;
    const normal = wallNormal(wall.box, this.position);
    if (!pushesInto(dir, normal)) return false;
    const route = routeNear(wall.tag, normal, this.position, CLIMB.grabReach);
    if (!route) return false;
    const airborne = this.currentMode === 'air';
    const recentlyPressed = this.sinceJumpPress < GRAB_BUFFER;
    if (!(recentlyPressed || input.isDown('Space') || airborne)) return false;
    this.currentMode = 'climb';
    this.currentGait = 'idle';
    this.velocity.set(0, 0, 0);
    this.yaw = yawOf(-normal.x, -normal.z);
    this.climb.grab(route, this.position);
    return true;
  }

  private tryVault(dir: Vec2): boolean {
    const landing = vaultLanding(this.ctx.collision.colliders, this.position, dir, RADIUS);
    if (!landing) return false;
    const rise = this.ctx.collision.groundAt(this.position.x + dir.x * 0.9, this.position.z + dir.z * 0.9, this.position.y + 2) - this.position.y;
    this.startAction(vault(this.position.clone(), landing, Math.max(0, rise)), true);
    return true;
  }

  private atEdge(dir: Vec2): boolean {
    const { collision } = this.ctx;
    return edgeAhead((x, z, y) => collision.groundAt(x, z, y, RADIUS * 0.5), this.position, dir, RADIUS);
  }

  private jump(): void {
    this.velocity.y = MOVE.jumpSpeed;
    this.currentMode = 'air';
    this.airTime = MOVE.coyoteTime;
  }

  /** Free-run leap off a roof edge: longer and flatter than a standing jump. */
  private leap(dir: Vec2): void {
    this.velocity.set(dir.x * PARKOUR.leapSpeed, PARKOUR.leapLift, dir.z * PARKOUR.leapSpeed);
    this.currentMode = 'air';
    this.airTime = MOVE.coyoteTime;
  }

  /** On a wall, input is read relative to the wall: push in to climb, sideways to shimmy, away to drop. */
  private updateClimb(dt: number): void {
    const { input } = this.ctx;
    const { forward, strafe } = input.moveAxes();
    const dir = inputDirection(this.camera.yaw, forward, strafe);
    const into = Math.sin(this.yaw) * dir.x + Math.cos(this.yaw) * dir.z;
    const pullingAway = into < -CLIMB_PULL_AWAY;
    if (input.wasPressed('KeyC') || pullingAway) {
      // Pulling away with jump held kicks off the wall backwards; otherwise just let go.
      const jumpOff = pullingAway && input.isDown('Space');
      const away = this.climb.release(jumpOff);
      this.currentMode = 'air';
      this.airTime = MOVE.coyoteTime;
      this.velocity.set(away.x, jumpOff ? MOVE.jumpSpeed * 0.75 : 0, away.z);
      if (jumpOff) this.yaw = yawOf(away.x, away.z);
      return;
    }
    // Any input that isn't pulling away climbs: the camera swings round while climbing, so the
    // held direction keeps changing meaning — up the route is the only way to go.
    const moving = dir.x !== 0 || dir.z !== 0;
    const up = (moving && into > -CLIMB_PUSH_IN) || input.isDown('Space');
    const fast = input.isDown('Space') && (input.isDown('ShiftLeft') || input.isDown('ShiftRight'));
    const step = this.climb.update(dt, this.position, { up, fast });
    if (step.restart) {
      this.anim = step.anim;
      this.character.play(step.anim, { once: true, fade: 0.06 });
    } else {
      this.setAnim(step.anim, { fade: 0.12 });
    }
    if (!step.finished) return;
    this.currentMode = 'ground';
    this.airTime = 0;
    this.lastWall = null;
    this.standingOnRoof = isRoof(surfaceUnder(this.ctx.collision.colliders, this.position, RADIUS));
  }

  private startAction(action: Action, keepMomentum = false): void {
    if (this.currentMode === 'dead' || this.currentMode === 'action') return;
    this.climb.release();
    this.currentMode = 'action';
    if (!keepMomentum) {
      this.currentGait = 'idle';
      this.velocity.set(0, Math.min(this.velocity.y, 0), 0);
    }
    this.action = action;
  }

  private updateAction(dt: number): void {
    const step = this.action?.update(dt);
    if (!step) return;
    this.setAnim(step.anim, { once: true, fade: 0.08 });
    if (step.position) this.position.set(step.position.x, step.position.y, step.position.z);
    else this.integrate(dt, step.drive ?? { x: 0, z: 0 }, step.drive ? MOVE.accel : MOVE.brake);
    if (!step.done || this.currentMode !== 'action') return;
    this.action = null;
    this.velocity.y = 0;
    const floor = this.ctx.collision.groundAt(this.position.x, this.position.z, this.position.y, RADIUS);
    this.currentMode = this.position.y - floor > 0.05 ? 'air' : 'ground';
    this.standingOnRoof = isRoof(surfaceUnder(this.ctx.collision.colliders, this.position, RADIUS));
  }

  /** Steers horizontal velocity toward `target`, applies gravity and resolves collisions. */
  private integrate(dt: number, target: Vec2, accel: number): void {
    const v = this.velocity;
    const h = approachVec(v.x, v.z, target.x, target.z, accel * dt);
    v.x = h.x;
    v.z = h.z;
    v.y -= MOVE.gravity * dt;
    const result = this.ctx.collision.move(this.position, v.clone().multiplyScalar(dt), RADIUS, HEIGHT);
    this.lastWall = result.wall;
    if (result.hitCeiling && v.y > 0) v.y = 0;
    if (result.grounded) {
      if (this.currentMode === 'air' && v.y < -ROLL_IMPACT) this.rollOnLanding();
      v.y = 0;
      this.airTime = 0;
      if (this.currentMode === 'air') this.currentMode = 'ground';
    } else {
      this.airTime += dt;
      if (this.currentMode === 'ground' && this.airTime > MOVE.coyoteTime) this.currentMode = 'air';
    }
    this.standingOnRoof = result.grounded && isRoof(surfaceUnder(this.ctx.collision.colliders, this.position, RADIUS));
  }

  /** A hard landing while moving turns into a forward roll. */
  private rollOnLanding(): void {
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (speed < 1) return;
    const dir = { x: this.velocity.x / speed, z: this.velocity.z / speed };
    this.startAction(roll(dir, Math.min(speed, MOVE.runSpeed * 0.8)), true);
  }

  private setAnim(name: AnimName, opts?: { once?: boolean; fade?: number }): void {
    if (name === this.anim) return;
    this.anim = name;
    this.character.play(name, { once: name === 'jump', ...opts });
  }

  private syncCharacter(): void {
    this.character.root.position.copy(this.position);
    this.character.root.rotation.y = this.yaw;
  }
}
