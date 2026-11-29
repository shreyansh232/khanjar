// Climbing a route hand over hand: hang on a hold, hop one hold up at a time
// (one climb-up animation per hop), and mantle onto the roof at the top.
import { Vector3 } from 'three';
import type { AnimName } from '../core/types';
import { type ClimbRoute, holdHeights } from '../world/climbRoutes';
import { CLIMB } from './climb';
import type { Vec2 } from './locomotion';

/** Hands sit this far above the feet while hanging, m. */
const HANG_REACH = 1.85;

interface Motion { from: Vector3; to: Vector3; t: number; duration: number }

export interface ClimbStep {
  /** Animation to show; `restart` asks for the one-shot climb clip to replay (a new hop). */
  anim: AnimName;
  restart: boolean;
  /** True once the mantle has put the body on the roof. */
  finished: boolean;
}

export class ClimbState {
  private route: ClimbRoute | null = null;
  private holds: number[] = [];
  private hold = 0;
  private hop: Motion | null = null;
  private mantle: Motion | null = null;
  private regrab = 0;

  constructor(private readonly radius: number) {}

  /** Counts down the re-grab delay; call every frame. */
  tick(dt: number): void {
    this.regrab = Math.max(0, this.regrab - dt);
  }

  canGrab(): boolean {
    return this.regrab === 0;
  }

  /** Takes hold of the first hold within reach above the feet and hangs from it. */
  grab(route: ClimbRoute, pos: Vector3): void {
    this.route = route;
    this.holds = holdHeights(route);
    this.hop = null;
    this.mantle = null;
    const reachable = this.holds.findIndex((h) => h >= pos.y + HANG_REACH - 0.45);
    this.hold = reachable < 0 ? this.holds.length : reachable;
    this.placeAt(pos, this.handY() - HANG_REACH);
    // Already within reach of the roof edge: straight into the mantle.
    if (reachable < 0) this.startMantle(pos);
  }

  /** Lets go; returns a push away from the wall (stronger for a jump-off). */
  release(jumpOff = false): Vec2 {
    const n = this.route?.normal ?? { x: 0, z: 0 };
    const push = jumpOff ? CLIMB.jumpOffSpeed : CLIMB.dropSpeed;
    if (this.route) this.regrab = CLIMB.regrabDelay;
    this.route = null;
    this.hop = null;
    this.mantle = null;
    return { x: n.x * push, z: n.z * push };
  }

  update(dt: number, pos: Vector3, input: { up: boolean; fast: boolean }): ClimbStep {
    if (!this.route) return { anim: 'idle', restart: false, finished: true };
    if (this.mantle) return this.advance(this.mantle, dt, pos, true);
    if (this.hop) return this.advance(this.hop, dt, pos, false);
    if (!input.up) return { anim: 'hang', restart: false, finished: false };
    if (this.atTop()) {
      this.startMantle(pos);
      return { anim: 'climb', restart: true, finished: false };
    }
    this.hold += 1;
    const duration = input.fast ? CLIMB.fastHopTime : CLIMB.hopTime;
    this.hop = { from: pos.clone(), to: this.feetAt(pos, this.handY() - HANG_REACH), t: 0, duration };
    return { anim: 'climb', restart: true, finished: false };
  }

  private advance(m: Motion, dt: number, pos: Vector3, isMantle: boolean): ClimbStep {
    m.t = Math.min(1, m.t + dt / m.duration);
    // Up first, then over the edge (for the mantle), so the body never clips the parapet.
    const rise = isMantle ? Math.min(1, m.t / 0.6) : easeInOut(m.t);
    const over = isMantle ? Math.max(0, (m.t - 0.4) / 0.6) : 1;
    pos.set(
      m.from.x + (m.to.x - m.from.x) * over,
      m.from.y + (m.to.y - m.from.y) * rise,
      m.from.z + (m.to.z - m.from.z) * over,
    );
    if (m.t < 1) return { anim: 'climb', restart: false, finished: false };
    if (isMantle) {
      this.route = null;
      this.mantle = null;
      return { anim: 'idle', restart: false, finished: true };
    }
    this.hop = null;
    return { anim: 'hang', restart: false, finished: false };
  }

  /** Past the last hold, the hands are on the roof edge itself. */
  private handY(): number {
    return this.hold < this.holds.length ? this.holds[this.hold] : (this.route?.top ?? 0);
  }

  /** On the highest hold: the next pull-up is the mantle. */
  private atTop(): boolean {
    return this.hold >= this.holds.length - 1;
  }

  private startMantle(pos: Vector3): void {
    const r = this.route;
    if (!r) return;
    const to = new Vector3(r.x - r.normal.x * CLIMB.mantleInset, r.top, r.z - r.normal.z * CLIMB.mantleInset);
    this.mantle = { from: pos.clone(), to, t: 0, duration: CLIMB.mantleTime };
  }

  /** Flush against the wall on the route's centre line, feet at `y`. */
  private feetAt(pos: Vector3, y: number): Vector3 {
    const r = this.route!;
    const gap = this.radius + 1e-3;
    return new Vector3(r.x + r.normal.x * gap, Math.max(pos.y, y), r.z + r.normal.z * gap);
  }

  private placeAt(pos: Vector3, y: number): void {
    pos.copy(this.feetAt(pos, y));
  }
}

function easeInOut(t: number): number {
  return t * t * (3 - 2 * t);
}
