// Arman: third-person controller. Camera-relative movement with momentum (arcs and lean at speed),
// jumping, free-running (hold run + jump: catch ledges, vault low obstacles, leap off roof edges),
// hand-over-hand ledge climbing, the leap strike, and scripted moves (strikes, blocks, dodges) handed in
// by the combat system, which also sets the fighting stance.
import { Vector3 } from 'three';
import { events, type Surface } from '../core/events';
import type { Character, Gait, GameContext, Player, PlayerAction, PlayerMode, Stance, Shot } from '../core/types';
import { timeWarp } from '../combat/timeWarp';
import { PLAYER } from '../combat/tuning';
import { leapStrike } from './actions';
import { PlayerBody } from './body';
import { SpringArmCamera } from './camera';
import { ClimbLook } from './climbLook';
import { PlayerFigure } from './figure';
import { type Ground, GroundMoves } from './groundMoves';
import { takeLanding } from './landing';
import { type LensGrid, sceneryOf } from './lensGrid';
import { MOVE, type Vec2, gaitOfSpeed, inputDirection, turnToward, wrapAngle, yawOf } from './locomotion';
import { driveAccel, Momentum, travelDirection, turnFirst, turnRateAt } from './motion';
import { Obstacles } from './obstacles';
import { PARKOUR } from './parkour';
import { Sneak, SNEAK } from './sneak';
import { brakeFor, roomToDrop, STOP, stopLength } from './stopping';
import { WallClimbing } from './wallClimbing';

/** How fast the camera swings behind a climber, rad/s, once the mouse has been idle for CLIMB_LOOK_IDLE s. */
const CLIMB_CAMERA_TURN = 4.5;
const CLIMB_LOOK_IDLE = 0.35;
/** The climbing camera sits a little to the climber's right so both arms and the legs show, not a flat back. */
const CLIMB_CAMERA_SIDE = 0.3;
/** Scripted moves reach their drive speed almost at once (a lunge must cover ground before the blade lands). */
const ACTION_ACCEL = 60;
/** A move turns him onto its line at once, but not between two frames, rad/s. */
const ACTION_TURN = 22;

/** How deep the knees bend for a jump, as the landing speed (m/s) that would bend them as much. */
const JUMP_DIP = 3;

export function createPlayer(ctx: GameContext, spawn: Vector3): Player {
  return new PlayerController(ctx, spawn);
}

class PlayerController implements Player {
  private readonly body: PlayerBody;
  private readonly figure: PlayerFigure;
  private readonly groundMoves: GroundMoves;
  /** What the keys ask of his legs this frame; null while he is not walking or running. */
  private asked: Ground | null = null;
  private readonly momentum = new Momentum();
  private readonly scenery: LensGrid | null;
  private readonly camera: SpringArmCamera;
  private readonly climbing: WallClimbing;
  private readonly obstacles: Obstacles;
  private hiddenByCamera = false;
  private currentGait: Gait = 'idle';
  private freeRun = false;
  private action: PlayerAction | null = null;
  /** Seconds until a jump already asked for leaves the ground (his knees are bending); 0 when none is. */
  private gathering = 0;
  /** Braking hard at the lip of a drop. */
  private teetering = false;
  /** How fast he turned last frame, rad/s. */
  private turning = 0;
  stance: Stance | null = null;
  reserveSpace = false;
  pace: number | null = null;
  private readonly climbLook = new ClimbLook();
  private readonly sneak = new Sneak();

  constructor(private readonly ctx: GameContext, spawn: Vector3) {
    this.body = new PlayerBody(spawn.clone(), ctx.collision);
    this.figure = new PlayerFigure(ctx, this.body);
    this.groundMoves = new GroundMoves(this.figure);
    this.scenery = sceneryOf(ctx.scene, ctx.collision);
    this.camera = new SpringArmCamera(ctx.camera, ctx.collision.colliders, 0, this.scenery);
    this.camera.snap(this.position);
    this.climbing = new WallClimbing(ctx.collision, ctx.input, this.character.root);
    this.obstacles = new Obstacles(ctx.collision, this.body, this.climbing);
  }

  get character(): Character { return this.figure.character; }
  get position(): Vector3 { return this.body.position; }
  get yaw(): number { return this.body.yaw; }
  set yaw(value: number) { this.body.yaw = value; }
  get controlYaw(): number { return this.camera.yaw; }
  get mode(): PlayerMode { return this.body.mode; }
  get gait(): Gait { return this.currentGait; }
  get freeRunning(): boolean { return this.freeRun; }
  get clinging(): boolean { return this.body.mode === 'climb' || this.figure.gripping; }
  get onRoof(): boolean { return this.body.onRoof; }
  get surface(): Surface { return this.body.surface; }

  perform(action: PlayerAction, interrupt = false): boolean {
    if (this.body.mode === 'dead' || this.body.mode === 'climb') return false;
    if (this.body.mode === 'action' && !interrupt) return false;
    if (this.body.mode === 'action') this.body.mode = 'ground';
    this.startAction(action, true);
    return this.action === action;
  }

  /** False (and no move) when the body is busy: a drop attack must not swing or turn mid-action. */
  performLeapStrike(at: Vector3, onHit: () => void): boolean {
    if (this.body.mode === 'dead' || this.body.mode === 'action') return false;
    const p = this.position;
    const away = Math.hypot(at.x - p.x, at.z - p.z) || 1;
    const short = Math.min(0.45, away);
    const to = { x: at.x - ((at.x - p.x) / away) * short, y: at.y, z: at.z - ((at.z - p.z) / away) * short };
    this.body.yaw = yawOf(at.x - p.x, at.z - p.z);
    this.startAction(leapStrike(p.clone(), to, onHit));
    return true;
  }

  kill(): void {
    if (this.body.mode === 'dead') return;
    this.leaveWall();
    this.body.mode = 'dead';
    this.action = null;
    this.currentGait = 'idle';
    this.body.velocity.set(0, Math.min(this.body.velocity.y, 0), 0);
    this.figure.play('die', { once: true, fade: 0.15 });
  }

  teleport(x: number, y: number, z: number, yaw?: number): void {
    this.position.set(x, y, z);
    if (yaw !== undefined) {
      this.body.yaw = yaw;
      this.camera.yaw = yaw;
    }
    this.leaveWall();
    this.body.velocity.set(0, 0, 0);
    this.body.place('ground');
    this.currentGait = 'idle';
    this.sneak.end();
    this.action = null;
    this.camera.snap(this.position);
    this.gathering = 0;
    this.figure.play('idle', { fade: 0 });
    this.figure.follow();
  }

  resetCamera(): void {
    this.camera.reseat(this.position, this.body.yaw);
  }

  glance(seconds: number, at?: Vector3, shot?: Shot): void {
    this.camera.glance(seconds, at, shot);
  }

  reframe(shot: Shot): void {
    this.camera.reframe(shot);
  }

  get attending(): Vector3 | null { return this.figure.eyes; }
  set attending(at: Vector3 | null) { this.figure.eyes = at; }

  readScenery(dt: number): void {
    this.scenery?.readOn(this.position.x, this.position.z, dt);
  }

  update(realDt: number): void {
    const dt = realDt * timeWarp.factor;
    const { input } = this.ctx;
    if (this.body.mode !== 'dead') this.camera.look(input, dt);
    this.climbing.tick(dt, this.body.mode === 'action');
    const yawBefore = this.body.yaw;
    if (this.body.mode === 'climb') this.updateClimb(dt);
    else if (this.body.mode === 'action') this.updateAction(dt);
    else if (this.body.mode === 'dead') this.body.step(dt, { x: 0, z: 0 }, 0);
    else this.updateMove(dt);
    if (this.body.mode !== 'ground') this.sneak.end();

    this.turning = dt > 0 ? wrapAngle(this.body.yaw - yawBefore) / dt : 0;
    if (!this.groundMoves.update(dt, this.asked)) this.figure.move(this.currentGait, this.stance !== null);
    this.asked = null;
    this.figure.update(dt, this.stance);
    const { forward, strafe } = input.moveAxes();
    this.camera.update(dt, {
      feet: this.position, running: this.currentGait === 'run',
      lift: this.climbLook.update(dt, this.position.y, this.body.mode === 'climb') - this.sneak.sink(dt),
      wall: this.climbing.wallFor(this.position) ?? undefined,
      fight: this.stance ? { lock: this.stance.face, threats: this.stance.threats ?? [] } : null,
      steering: forward !== 0 || strafe !== 0,
    });
    this.camera.viewSide = this.body.mode === 'climb' ? CLIMB_CAMERA_SIDE : 0;
    this.hideWhenLensIsClose();
  }

  /** A lens squeezed against the head by a wall would sit inside the turban: hide the model until it backs off. */
  private hideWhenLensIsClose(): void {
    const root = this.character.root;
    if (this.camera.tooClose && root.visible) {
      root.visible = false;
      this.hiddenByCamera = true;
    } else if (!this.camera.tooClose && this.hiddenByCamera) {
      root.visible = true;
      this.hiddenByCamera = false;
    }
  }

  private updateMove(dt: number): void {
    const { input } = this.ctx;
    const { forward, strafe } = input.moveAxes();
    const dir = inputDirection(this.camera.yaw, forward, strafe);
    const moving = dir.x !== 0 || dir.z !== 0;
    const shift = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
    const running = moving && shift;
    const freeRun = running && (input.isDown('Space') || input.wasPressed('Space'));
    this.freeRun = freeRun;
    // Shift + C: free-run down (lower over a roof edge into a hang, or hop down with a roll). A tap counts for both.
    const freeDown = running && !freeRun && (input.isDown('KeyC') || input.wasPressed('KeyC'));
    const fighting = this.stance !== null && !running;
    // He keeps his front to the man he fights, and to one he is attending to, and steps round him.
    const front = this.attending ?? (fighting ? this.stance?.face : null);
    const circling = !!front;
    const body = this.body;
    // With Shift, C is free-running down.
    this.sneak.update(input.wasPressed('KeyC') && !shift && this.pace === null, body.mode === 'ground' && !running && !fighting);
    const planting = body.mode === 'ground' && this.momentum.plants(body.velocity, dir);
    const turnRate = planting ? MOVE.plantTurnRate : turnRateAt(body.groundSpeed);
    if (front) this.face(front, dt);
    else if (moving) body.yaw = turnToward(body.yaw, yawOf(dir.x, dir.z), turnRate * dt);

    // Mid-fight a dodge toward a facade must not latch onto it (an escape exploit): free-running still can.
    if ((!fighting || freeRun) && this.tryScramble(dt, moving ? dir : null, running)) return;
    if (moving && (!fighting || freeRun) && this.climbing.tryGrab(body, dir, freeRun, { forward, strafe })) return;
    const grounded = body.mode === 'ground';
    if (grounded && freeDown && this.obstacles.down(dir)) return;
    if (grounded && running && this.tryOver(dir)) return;
    if (grounded && freeRun && body.onRoof && this.obstacles.atEdge(dir)) {
      body.launch({ x: dir.x * PARKOUR.leapSpeed, z: dir.z * PARKOUR.leapSpeed }, PARKOUR.leapLift);
      events.emit('jump', { at: this.position.clone() });
    } else if (!fighting && !this.reserveSpace && input.wasPressed('Space') && body.airTime < MOVE.coyoteTime && body.velocity.y <= 0) {
      this.gathering = MOVE.jumpGather;
      this.sneak.end();
      this.character.absorb(JUMP_DIP);
    }
    this.leaveGround(dt);

    // Partial stick tilt walks slower.
    const tilt = Math.min(1, Math.hypot(forward, strafe));
    const jog = this.momentum.runSpeed(dt, running, body.groundSpeed, this.turning);
    const backing = Math.sin(body.yaw) * dir.x + Math.cos(body.yaw) * dir.z < -0.5;
    const top = this.sneak.on ? SNEAK.speed * Math.max(0.4, tilt)
      : fighting ? (backing ? PLAYER.stanceBackSpeed : PLAYER.stanceSpeed) * tilt : freeRun ? Math.max(MOVE.freeRunSpeed, jog)
        : running ? jog : MOVE.walkSpeed * Math.max(0.4, tilt);
    const off = moving && running ? Math.abs(wrapAngle(yawOf(dir.x, dir.z) - body.yaw)) : 0;
    const speed = planting ? 0 : Math.min(top, this.pace ?? top) * turnFirst(off);
    const travel = moving && !circling ? travelDirection(body.yaw, dir, body.groundSpeed) : dir;
    const accel = body.mode === 'air' ? MOVE.airAccel : planting ? this.brake(MOVE.plantBrake)
      : moving ? this.push(dir, top, running) : this.brake(this.stance ? STOP.fight : MOVE.brake);
    const { x: vx, z: vz } = body.velocity;
    const landing = body.step(dt, { x: travel.x * speed, z: travel.z * speed }, accel);
    if (body.lastWall) this.bump(vx, vz);
    this.currentGait = this.sneak.on ? 'sneak' : gaitOfSpeed(body.groundSpeed);
    this.asked = {
      speed: body.groundSpeed, moving, running, planting, heading: body.yaw, off: moving ? wrapAngle(yawOf(dir.x, dir.z) - body.yaw) : 0,
      free: body.mode === 'ground' && !fighting && !this.sneak.on && this.gathering <= 0, brake: accel,
    };
    if (landing > 0) takeLanding(body, this.character, landing, freeDown, (action, keep) => this.startAction(action, keep));
  }

  /** What his legs give toward `dir`, m/s²: a step turned straight back, or slowed from a run, is braked first. */
  private push(dir: Vec2, top: number, running: boolean): number {
    const { velocity, groundSpeed } = this.body;
    if (!running && velocity.x * dir.x + velocity.z * dir.z < 0) return STOP.turnBack;
    if (!running && groundSpeed > top * 1.1) return this.stance ? STOP.fight : MOVE.brake;
    return driveAccel(groundSpeed, top);
  }

  /** How hard he brakes, m/s²: `usual`, but short of a drop he digs in and teeters, unless his knees are bent to jump. */
  private brake(usual: number): number {
    const { body } = this;
    const speed = body.groundSpeed;
    if (speed < MOVE.walkSpeed * 0.5 || this.gathering > 0) return usual;
    const way = { x: body.velocity.x / speed, z: body.velocity.z / speed };
    // In the open, left to himself, he pulls up over a stride or two; a drop ahead has him check as hard as ever.
    const easy = usual === MOVE.brake ? MOVE.openBrake : usual;
    const room = roomToDrop((x, z, y) => this.ctx.collision.groundAt(x, z, y), body.position, way, stopLength(speed, easy));
    const brake = brakeFor(speed, room, room < Infinity ? usual : easy);
    if (brake > STOP.teeterFrom && room < Infinity && !this.teetering) this.character.flinch(way, STOP.teeterForce);
    this.teetering = brake > STOP.teeterFrom;
    return brake;
  }

  /** Stopped by a wall at (`vx`, `vz`) m/s: his body carries on into it, his knees give, and he rocks back. */
  private bump(vx: number, vz: number): void {
    const lost = Math.hypot(vx - this.body.velocity.x, vz - this.body.velocity.z);
    if (lost < MOVE.bumpFrom || this.body.mode !== 'ground') return;
    this.character.flinch({ x: vx, z: vz }, lost * MOVE.bumpForce);
    this.character.absorb(lost);
  }

  /** Springs into a jump once his knees have bent for it. */
  private leaveGround(dt: number): void {
    if (this.gathering <= 0) return;
    this.gathering -= dt;
    if (this.gathering > 0) return;
    this.body.launch({ x: this.body.velocity.x, z: this.body.velocity.z }, MOVE.jumpSpeed);
    events.emit('jump', { at: this.position.clone() });
  }

  /** In a fight: turn to face the locked enemy. */
  private face(at: { x: number; z: number }, dt: number): void {
    const p = this.position;
    this.body.yaw = turnToward(this.body.yaw, yawOf(at.x - p.x, at.z - p.z), MOVE.turnRate * dt);
  }

  private updateClimb(dt: number): void {
    // Swing the camera round behind the climber so it hangs off the wall, not along it — unless the
    // player is steering it.
    if (this.camera.sinceLook > CLIMB_LOOK_IDLE) {
      this.camera.yaw = turnToward(this.camera.yaw, this.body.yaw, CLIMB_CAMERA_TURN * dt);
    }
    const axes = this.ctx.input.moveAxes();
    const frame = this.climbing.update(this.body, dt, inputDirection(this.camera.yaw, axes.forward, axes.strafe), axes);
    // Over the top with a key held, the first frame on the roof already walks.
    this.currentGait = this.body.mode === 'ground' ? gaitOfSpeed(this.body.groundSpeed) : 'idle';
    this.figure.show(frame.anim, frame.clipTime, 0.15);
    this.character.setLimbTargets(this.body.mode === 'climb' ? frame.targets : null);
  }

  private tryOver(dir: Vec2): boolean {
    const over = this.obstacles.over(dir, this.character);
    if (over) this.startAction(over, true);
    return over !== null;
  }

  private tryScramble(dt: number, way: Vec2 | null, running: boolean): boolean {
    const { input } = this.ctx;
    // A quick tap is over before the frame that hears of it.
    const jumping = (input.isDown('Space') || input.wasPressed('Space') || this.gathering > 0) && (running || !this.reserveSpace);
    const onto = this.obstacles.onto(way, running, jumping);
    if (!onto) return false;
    this.startAction(onto, true);
    this.updateAction(dt);
    return true;
  }

  private startAction(action: PlayerAction, keepMomentum = false): void {
    if (this.body.mode === 'dead' || this.body.mode === 'action') return;
    this.leaveWall();
    this.body.mode = 'action';
    if (this.sneak.on) this.currentGait = 'idle';
    this.sneak.end();
    if (!keepMomentum) {
      this.currentGait = 'idle';
      this.body.velocity.set(0, Math.min(this.body.velocity.y, 0), 0);
    }
    this.action = action;
    this.gathering = 0;
    this.figure.restart();
  }

  private updateAction(dt: number): void {
    const step = this.action?.update(dt);
    if (!step) return;
    this.figure.act(step);
    if (step.face !== undefined) this.body.yaw = turnToward(this.body.yaw, step.face, ACTION_TURN * dt);
    if (step.position) this.position.set(step.position.x, step.position.y, step.position.z);
    else this.body.step(dt, step.drive ?? { x: 0, z: 0 }, step.drive ? ACTION_ACCEL : MOVE.brake);
    if (!step.done || this.body.mode !== 'action') return;
    this.action = null;
    this.body.settle();
  }

  private leaveWall(): void {
    this.climbing.release();
    this.character.setLimbTargets(null);
  }
}
