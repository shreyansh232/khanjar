// Pure projectile maths: the launch velocity that lands a shot on a (moving) target under gravity,
// random spread, a simple integrator and segment-vs-body tests. No Three.js, so it is all unit-tested.

export interface V3 { x: number; y: number; z: number }

export interface Aim {
  velocity: V3;
  /** Seconds until the shot arrives. */
  flightTime: number;
  /** Where the shot lands (the target's predicted position). */
  point: V3;
}

/**
 * Launch velocity of the low arc from `from` to `to` at `speed` under `gravity` (m/s²), or null when the
 * target is out of range. Straight up or down for a target right above or below.
 */
export function aimVelocity(from: V3, to: V3, speed: number, gravity: number): V3 | null {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const dy = to.y - from.y;
  const d = Math.hypot(dx, dz);
  if (d < 1e-6) return { x: 0, y: Math.sign(dy || 1) * speed, z: 0 };
  const v2 = speed * speed;
  const root = v2 * v2 - gravity * (gravity * d * d + 2 * dy * v2);
  if (root < 0) return null;
  const angle = Math.atan((v2 - Math.sqrt(root)) / (gravity * d));
  const horizontal = Math.cos(angle) * speed;
  return { x: (dx / d) * horizontal, y: Math.sin(angle) * speed, z: (dz / d) * horizontal };
}

/** Out of range: the farthest-reaching 45° lob toward the target. */
function lob(from: V3, to: V3, speed: number): V3 {
  const d = Math.hypot(to.x - from.x, to.z - from.z) || 1;
  const s = speed * Math.SQRT1_2;
  return { x: ((to.x - from.x) / d) * s, y: s, z: ((to.z - from.z) / d) * s };
}

/**
 * Aims at where a target moving at `targetVelocity` will be when the shot arrives. `lead` scales the
 * prediction (1 = perfect, 0 = aim at where he stands now), so a shot can be dodged by changing course.
 */
export function leadAim(from: V3, target: V3, targetVelocity: V3, speed: number, gravity: number, lead = 1): Aim {
  let flightTime = Math.hypot(target.x - from.x, target.z - from.z) / speed;
  let point = target;
  let velocity = aimVelocity(from, point, speed, gravity) ?? lob(from, point, speed);
  for (let i = 0; i < 3; i++) {
    point = {
      x: target.x + targetVelocity.x * flightTime * lead,
      y: target.y + targetVelocity.y * flightTime * lead,
      z: target.z + targetVelocity.z * flightTime * lead,
    };
    velocity = aimVelocity(from, point, speed, gravity) ?? lob(from, point, speed);
    const horizontal = Math.hypot(velocity.x, velocity.z);
    flightTime = horizontal > 1e-6 ? Math.hypot(point.x - from.x, point.z - from.z) / horizontal : flightTime;
  }
  return { velocity, flightTime, point };
}

/**
 * Turns `velocity` by up to `angle` radians in a random direction. `r1` and `r2` are uniform [0, 1)
 * numbers (radius and bearing); radius is square-rooted so shots spread evenly over the cone.
 */
export function spread(velocity: V3, angle: number, r1: number, r2: number): V3 {
  const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
  if (speed < 1e-9 || angle <= 0) return { ...velocity };
  const f = { x: velocity.x / speed, y: velocity.y / speed, z: velocity.z / speed };
  // Any vector not parallel to the flight direction yields a perpendicular basis.
  const helper = Math.abs(f.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
  const u = normalise(cross(f, helper));
  const w = cross(f, u);
  const offset = Math.tan(angle) * Math.sqrt(r1);
  const bearing = r2 * Math.PI * 2;
  const out = normalise({
    x: f.x + (u.x * Math.cos(bearing) + w.x * Math.sin(bearing)) * offset,
    y: f.y + (u.y * Math.cos(bearing) + w.y * Math.sin(bearing)) * offset,
    z: f.z + (u.z * Math.cos(bearing) + w.z * Math.sin(bearing)) * offset,
  });
  return { x: out.x * speed, y: out.y * speed, z: out.z * speed };
}

/** Advances a flight by `dt` under `gravity` (semi-implicit Euler); mutates both vectors. */
export function stepFlight(position: V3, velocity: V3, gravity: number, dt: number): void {
  velocity.y -= gravity * dt;
  position.x += velocity.x * dt;
  position.y += velocity.y * dt;
  position.z += velocity.z * dt;
}

/**
 * First point of the segment a→b inside an upright cylinder (feet at `base`), as a 0..1 fraction of the
 * segment, or null when it misses.
 */
export function segmentHitsCylinder(a: V3, b: V3, base: V3, radius: number, height: number): number | null {
  let t0 = 0;
  let t1 = 1;
  // Height slab.
  const dy = b.y - a.y;
  if (Math.abs(dy) < 1e-9) {
    if (a.y < base.y || a.y > base.y + height) return null;
  } else {
    const lo = (base.y - a.y) / dy;
    const hi = (base.y + height - a.y) / dy;
    t0 = Math.max(t0, Math.min(lo, hi));
    t1 = Math.min(t1, Math.max(lo, hi));
  }
  if (t0 > t1) return null;
  // Circle in the ground plane.
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const fx = a.x - base.x;
  const fz = a.z - base.z;
  const qa = dx * dx + dz * dz;
  const qc = fx * fx + fz * fz - radius * radius;
  if (qa < 1e-12) return qc <= 0 ? t0 : null;
  const qb = 2 * (fx * dx + fz * dz);
  const disc = qb * qb - 4 * qa * qc;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  t0 = Math.max(t0, (-qb - sq) / (2 * qa));
  t1 = Math.min(t1, (-qb + sq) / (2 * qa));
  return t0 <= t1 ? t0 : null;
}

function cross(a: V3, b: V3): V3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

function normalise(v: V3): V3 {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}
