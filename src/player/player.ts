// Arman: third-person controller with camera-relative movement, jumping, wall climbing and the stab.
import { Vector3 } from 'three';
import type { Collider } from '../core/collision';
import type { AnimName, Character, Gait, GameContext, Player, PlayerMode } from '../core/types';
import { SpringArmCamera } from './camera';
import {
  CLIMB, isRoof, mantleTarget, pushesInto, readyToMantle, snapToFace, surfaceUnder, wallNormal,
} from './climb';
import {
  MOVE, type Vec2, approachVec, gaitFor, inputDirection, locomotionAnim, speedFor, turnToward, yawOf,
} from './locomotion';

const RADIUS = 0.3;
const HEIGHT = 1.75;
const STAB = { hitAt: 0.3, duration: 0.8 } as const;

interface Climb { wall: Collider; normal: Vec2; mantle: { from: Vector3; to: Vector3; t: number } | null }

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
  private lastWall: Collider | null = null;
  private climb: Climb | null = null;
  private airTime = 0;
  private regrabTimer = 0;
  private action: { time: number; onHit: (() => void) | null } | null = null;
  private anim: AnimName = 'idle';

  constructor(private readonly ctx: GameContext, spawn: Vector3) {
    this.character = ctx.characters.create('player', 0);
    ctx.scene.add(this.character.root);
    this.position = spawn.clone();
    this.camera = new SpringArmCamera(ctx.camera, ctx.collision.colliders, this.yaw);
    this.camera.snap(this.position);
    this.syncCharacter();
  }

  get mode(): PlayerMode { return this.currentMode; }
  get gait(): Gait { return this.currentGait; }
  get onRoof(): boolean { return this.standingOnRoof; }

  performStab(onHit: () => void): void {
    if (this.currentMode === 'dead' || this.currentMode === 'action') return;
    this.climb = null;
    this.currentMode = 'action';
    this.currentGait = 'idle';
    this.velocity.set(0, Math.min(this.velocity.y, 0), 0);
    this.action = { time: 0, onHit };
    this.setAnim('stab', { once: true, fade: 0.08 });
  }

  kill(): void {
    if (this.currentMode === 'dead') return;
    this.currentMode = 'dead';
    this.climb = null;
    this.action = null;
    this.currentGait = 'idle';
    this.velocity.set(0, Math.min(this.velocity.y, 0), 0);
    this.setAnim('die', { once: true, fade: 0.15 });
  }

  teleport(x: number, y: number, z: number): void {
    this.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
    this.currentMode = 'ground';
    this.currentGait = 'idle';
    this.climb = null;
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
    this.regrabTimer = Math.max(0, this.regrabTimer - dt);
    if (this.currentMode === 'climb') this.updateClimb(dt);
    else if (this.currentMode === 'action') this.updateAction(dt);
    else if (this.currentMode === 'dead') this.integrate(dt, { x: 0, z: 0 }, 0);
    else this.updateMove(dt);

    if (this.currentMode !== 'action' && this.currentMode !== 'dead') {
      this.setAnim(locomotionAnim(this.currentMode, this.currentGait, this.velocity.y, this.airTime));
    }
    this.syncCharacter();
    this.character.update(dt);
    this.camera.update(dt, this.position, this.currentGait === 'run');
  }

  private updateMove(dt: number): void {
    const { input } = this.ctx;
    const forward = Number(input.isDown('KeyW')) - Number(input.isDown('KeyS'));
    const strafe = Number(input.isDown('KeyD')) - Number(input.isDown('KeyA'));
    const dir = inputDirection(this.camera.yaw, forward, strafe);
    const moving = dir.x !== 0 || dir.z !== 0;
    const running = moving && (input.isDown('ShiftLeft') || input.isDown('ShiftRight'));
    this.currentGait = gaitFor(moving, running);
    if (moving) this.yaw = turnToward(this.yaw, yawOf(dir.x, dir.z), MOVE.turnRate * dt);

    if (this.tryGrab(dir)) return;
    // airTime is 0 while grounded and stays under coyoteTime for a moment after running off an edge.
    if (input.wasPressed('Space') && this.airTime < MOVE.coyoteTime && this.velocity.y <= 0) {
      this.velocity.y = MOVE.jumpSpeed;
      this.currentMode = 'air';
      this.airTime = MOVE.coyoteTime;
    }
    const speed = speedFor(this.currentGait);
    const accel = this.currentMode === 'air' ? MOVE.airAccel : moving ? MOVE.accel : MOVE.brake;
    this.integrate(dt, { x: dir.x * speed, z: dir.z * speed }, accel);
  }

  /** Grabs a climbable wall we are pushing into when Space is pressed (or held while airborne / holding W). */
  private tryGrab(dir: Vec2): boolean {
    const { input } = this.ctx;
    const wall = this.lastWall;
    if (!wall?.climbable || this.regrabTimer > 0) return false;
    const normal = wallNormal(wall.box, this.position);
    if (!pushesInto(dir, normal)) return false;
    const spaceHeld = input.isDown('Space');
    const wantsClimb = input.wasPressed('Space')
      || (spaceHeld && (this.currentMode === 'air' || input.isDown('KeyW')));
    if (!wantsClimb) return false;
    this.startClimb(wall, normal);
    return true;
  }

  private startClimb(wall: Collider, normal: Vec2): void {
    this.currentMode = 'climb';
    this.currentGait = 'idle';
    this.climb = { wall, normal, mantle: null };
    this.velocity.set(0, 0, 0);
    this.yaw = yawOf(-normal.x, -normal.z);
    snapToFace(wall.box, normal, this.position, RADIUS);
  }

  private updateClimb(dt: number): void {
    const climb = this.climb;
    if (!climb) return;
    if (climb.mantle) return this.updateMantle(climb, dt);
    const { input } = this.ctx;
    if (input.wasPressed('KeyS') || input.wasPressed('KeyC')) return this.dropFromWall(climb.normal);

    const up = input.isDown('KeyW') || input.isDown('Space') ? CLIMB.speed : 0;
    const side = Number(input.isDown('KeyD')) - Number(input.isDown('KeyA'));
    const right = { x: -Math.cos(this.yaw), z: Math.sin(this.yaw) };
    this.position.y += up * dt;
    this.position.x += right.x * side * CLIMB.shimmySpeed * dt;
    this.position.z += right.z * side * CLIMB.shimmySpeed * dt;
    snapToFace(climb.wall.box, climb.normal, this.position, RADIUS);

    const roof = climb.wall.box.max.y;
    if (readyToMantle(this.position.y, roof)) {
      const to = mantleTarget(climb.wall.box, climb.normal, this.position, CLIMB.mantleInset);
      climb.mantle = { from: this.position.clone(), to: new Vector3(to.x, to.y, to.z), t: 0 };
    }
  }

  /** Up first, then over the edge, so the body never clips through the parapet. */
  private updateMantle(climb: Climb, dt: number): void {
    const m = climb.mantle;
    if (!m) return;
    m.t = Math.min(1, m.t + dt / CLIMB.mantleTime);
    const rise = Math.min(1, m.t / 0.6);
    const over = Math.max(0, (m.t - 0.4) / 0.6);
    this.position.set(
      m.from.x + (m.to.x - m.from.x) * over,
      m.from.y + (m.to.y - m.from.y) * rise,
      m.from.z + (m.to.z - m.from.z) * over,
    );
    if (m.t < 1) return;
    this.climb = null;
    this.currentMode = 'ground';
    this.airTime = 0;
    this.lastWall = null;
    this.standingOnRoof = isRoof(surfaceUnder(this.ctx.collision.colliders, this.position, RADIUS));
  }

  private dropFromWall(normal: Vec2): void {
    this.climb = null;
    this.currentMode = 'air';
    this.airTime = MOVE.coyoteTime;
    this.regrabTimer = CLIMB.regrabDelay;
    this.velocity.set(normal.x * CLIMB.dropSpeed, 0, normal.z * CLIMB.dropSpeed);
  }

  private updateAction(dt: number): void {
    const action = this.action;
    if (!action) return;
    action.time += dt;
    if (action.onHit && action.time >= STAB.hitAt) {
      const onHit = action.onHit;
      action.onHit = null;
      onHit();
    }
    this.integrate(dt, { x: 0, z: 0 }, MOVE.brake);
    if (action.time >= STAB.duration && this.currentMode === 'action') {
      this.action = null;
      this.currentMode = this.airTime > 0 ? 'air' : 'ground';
    }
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
      v.y = 0;
      this.airTime = 0;
      if (this.currentMode === 'air') this.currentMode = 'ground';
    } else {
      this.airTime += dt;
      if (this.currentMode === 'ground' && this.airTime > MOVE.coyoteTime) this.currentMode = 'air';
    }
    this.standingOnRoof = result.grounded && isRoof(surfaceUnder(this.ctx.collision.colliders, this.position, RADIUS));
  }

  private setAnim(name: AnimName, opts?: { once?: boolean; fade?: number }): void {
    if (name === this.anim && !opts?.once) return;
    this.anim = name;
    this.character.play(name, { once: name === 'jump', ...opts });
  }

  private syncCharacter(): void {
    this.character.root.position.copy(this.position);
    this.character.root.rotation.y = this.yaw;
  }
}
