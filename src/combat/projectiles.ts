// Arrows and thrown knives in flight: they fly under gravity, are tested each step against the world's boxes,
// the ground and whatever bodies the caller offers, and report where they ended. Stuck arrows stay in the
// world for a while, then shrink away.
import { Box3, type Object3D, Quaternion, Ray, type Scene, Vector3 } from 'three';
import type { CollisionWorld } from '../core/collision';
import { arrowProp, arrowTrail, throwingKnifeProp } from '../characters/rangedProps';
import { segmentHitsCylinder, stepFlight } from './ballistics';
import { RANGED } from './tuning';

export type FlightKind = 'arrow' | 'knife';

export interface Flight {
  readonly kind: FlightKind;
  readonly position: Vector3;
  readonly velocity: Vector3;
  readonly mesh: Object3D;
  age: number;
  /** Set once the flight has been through a body that let it pass (a rolled-through arrow). */
  passed: boolean;
  /** An arrow's whoosh has played as it neared the player. */
  heard: boolean;
}

/** A body a flight can strike: an upright cylinder standing at `position`. */
export interface Target<T> {
  readonly who: T;
  readonly position: Vector3;
  readonly radius: number;
  readonly height: number;
}

export interface Hooks<T> {
  /** Bodies this kind of flight can hit this frame. */
  bodies(kind: FlightKind): readonly Target<T>[];
  /** A flight reached a body; true when it stops there, false when it passes through. */
  body(flight: Flight, target: Target<T>, point: Vector3): boolean;
  /** A flight hit the world and stopped; its mesh is still in the scene (see `stickArrow`). */
  world(flight: Flight, point: Vector3, surface: 'wall' | 'ground'): void;
}

const GRAVITY: Record<FlightKind, number> = { arrow: RANGED.arrow.gravity, knife: RANGED.knife.gravity };
/** Thrown knives tumble end over end at this rate, rad/s. */
const KNIFE_SPIN = 30;
/** How deep a stuck arrow sits, m past the surface (its centre). */
const EMBED = 0.05;
const SHRINK_SECONDS = 1.5;
const FORWARD = new Vector3(0, 0, 1);

const ray = new Ray();
const segmentBox = new Box3();
const hitPoint = new Vector3();
const step = new Vector3();
const heading = new Quaternion();
const tumble = new Quaternion();
const spinAxis = new Vector3(1, 0, 0);

interface Stuck {
  mesh: Object3D;
  left: number;
}

export class Projectiles {
  private flights: Flight[] = [];
  private stuck: Stuck[] = [];
  private readonly arrow = arrowProp();
  private readonly trail = arrowTrail();
  private readonly knife = throwingKnifeProp();

  constructor(private readonly scene: Scene, private readonly collision: CollisionWorld) {}

  /** Arrows and knives in the air right now. */
  get active(): readonly Flight[] { return this.flights; }
  get arrowsInFlight(): number { return this.flights.filter((f) => f.kind === 'arrow').length; }
  get knivesInFlight(): number { return this.flights.filter((f) => f.kind === 'knife').length; }
  get arrowsStuck(): number { return this.stuck.length; }

  launch(kind: FlightKind, from: Vector3, velocity: Vector3): Flight {
    const mesh = (kind === 'arrow' ? this.arrow : this.knife).clone();
    if (kind === 'arrow') mesh.add(this.trail.clone());
    mesh.position.copy(from);
    this.scene.add(mesh);
    const flight: Flight = { kind, position: from.clone(), velocity: velocity.clone(), mesh, age: 0, passed: false, heard: false };
    this.orient(flight);
    this.flights.push(flight);
    return flight;
  }

  /** Stops `flight` and leaves its mesh behind (the caller keeps a knife as a pickup). */
  end(flight: Flight): void {
    this.flights.splice(this.flights.indexOf(flight), 1);
  }

  /** Stops an arrow and plants it in the world at `point`; it fades after a while. */
  stickArrow(flight: Flight, point: Vector3): void {
    this.end(flight);
    flight.mesh.getObjectByName('trail')?.removeFromParent();
    flight.mesh.position.copy(point).addScaledVector(step.copy(flight.velocity).normalize(), EMBED);
    this.stuck.push({ mesh: flight.mesh, left: RANGED.arrow.stuckSeconds });
    while (this.stuck.length > RANGED.arrow.maxStuck) this.discard(this.stuck.shift());
  }

  /** Removes a flight's mesh (an arrow that hit someone). */
  dispose(flight: Flight): void {
    this.end(flight);
    flight.mesh.removeFromParent();
  }

  update<T>(dt: number, hooks: Hooks<T>): void {
    for (const flight of [...this.flights]) this.advance(flight, dt, hooks);
    for (const s of [...this.stuck]) {
      s.left -= dt;
      s.mesh.scale.setScalar(Math.max(0, Math.min(1, s.left / SHRINK_SECONDS)));
      if (s.left <= 0) {
        this.stuck.splice(this.stuck.indexOf(s), 1);
        this.discard(s);
      }
    }
  }

  /** Takes every arrow out of the air, leaving those already stuck. */
  dropArrows(): void {
    for (const flight of this.flights.filter((f) => f.kind === 'arrow')) this.dispose(flight);
  }

  clear(): void {
    for (const f of this.flights) f.mesh.removeFromParent();
    for (const s of this.stuck) s.mesh.removeFromParent();
    this.flights = [];
    this.stuck = [];
  }

  private discard(s: Stuck | undefined): void {
    s?.mesh.removeFromParent();
  }

  private advance<T>(flight: Flight, dt: number, hooks: Hooks<T>): void {
    const from = flight.position.clone();
    stepFlight(flight.position, flight.velocity, GRAVITY[flight.kind], dt);
    flight.age += dt;
    const world = this.worldHit(from, flight.position);
    let nearest = world ? world.t : Infinity;
    let victim: Target<T> | null = null;
    let victimT = Infinity;
    if (!flight.passed || flight.kind === 'knife') {
      for (const target of hooks.bodies(flight.kind)) {
        const t = segmentHitsCylinder(from, flight.position, target.position, target.radius, target.height);
        if (t !== null && t < victimT && t < nearest) {
          victim = target;
          victimT = t;
        }
      }
    }
    if (victim) {
      const point = from.clone().lerp(flight.position, victimT);
      if (hooks.body(flight, victim, point)) {
        flight.position.copy(point);
        flight.mesh.position.copy(point);
        return;
      }
      flight.passed = true;
    }
    if (world) {
      flight.position.copy(world.point);
      flight.mesh.position.copy(world.point);
      hooks.world(flight, world.point, world.surface);
      return;
    }
    flight.mesh.position.copy(flight.position);
    this.orient(flight);
  }

  private orient(flight: Flight): void {
    heading.setFromUnitVectors(FORWARD, step.copy(flight.velocity).normalize());
    if (flight.kind === 'knife') heading.multiply(tumble.setFromAxisAngle(spinAxis, flight.age * KNIFE_SPIN));
    flight.mesh.quaternion.copy(heading);
  }

  /** Nearest box or ground crossed by the segment a→b, or null. */
  private worldHit(a: Vector3, b: Vector3): { t: number; point: Vector3; surface: 'wall' | 'ground' } | null {
    const length = step.subVectors(b, a).length();
    if (length < 1e-9) return null;
    ray.origin.copy(a);
    ray.direction.copy(step).divideScalar(length);
    segmentBox.setFromPoints([a, b]);
    let best = length;
    let surface: 'wall' | 'ground' | null = null;
    for (const { box } of this.collision.near((a.x + b.x) / 2, (a.z + b.z) / 2, length / 2)) {
      if (!box.intersectsBox(segmentBox) || box.containsPoint(a)) continue;
      if (!ray.intersectBox(box, hitPoint)) continue;
      const d = hitPoint.distanceTo(a);
      if (d <= best) {
        best = d;
        surface = 'wall';
      }
    }
    if (a.y > 0 && b.y <= 0) {
      const d = (a.y / (a.y - b.y)) * length;
      if (d <= best) {
        best = d;
        surface = 'ground';
      }
    }
    if (!surface) return null;
    return { t: best / length, point: a.clone().addScaledVector(ray.direction, best), surface };
  }
}
