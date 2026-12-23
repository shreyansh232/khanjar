// A weapon let go by a dying man: a stiff rod that falls from his hand, clatters down and lies where it stops. It stays
// a child of the hand (he may get up again in a new game) and is only drawn somewhere else.
import { Box3, type Object3D, Quaternion, Vector3 } from 'three';
import type { GroundAt } from './motion/feet';

const GRAVITY = 9.8;
const STEP = 1 / 120;
/** Half the thickness of a blade or shaft, m: how high it lies. */
const THICK = 0.015;
/** Share of the sliding speed kept per step on the ground, and of the fall thrown back up. */
const SLIDE = 0.8;
const BOUNCE = 0.3;
/** The far end leaves the hand turning this much faster than the grip, m/s: it does not drop flat. */
const TUMBLE = 0.8;
/** It has come to rest within this long, s. */
const FALLS_FOR = 3;

const NOW = new Quaternion();
const LINE = new Vector3();
const PLACE = new Vector3();

export class Dropped {
  /** Its two ends: [now, a step ago], world. */
  private readonly ends: Array<[Vector3, Vector3]>;
  private readonly length: number;
  /** The rod's turn in the world when it was let go, the way it lay, and where along it the prop's own origin is. */
  private readonly turned: Quaternion;
  private readonly lay: Vector3;
  private readonly origin: number;
  private readonly held: { position: Vector3; quaternion: Quaternion };
  private time = 0;

  /** `velocity` is the hand's, m/s. The prop's own long axis is Y. */
  constructor(private readonly prop: Object3D, velocity: Vector3, private readonly ground: GroundAt) {
    this.held = { position: prop.position.clone(), quaternion: prop.quaternion.clone() };
    this.turned = prop.getWorldQuaternion(new Quaternion());
    const at = prop.getWorldPosition(new Vector3());
    const { min, max } = extent(prop);
    this.lay = new Vector3(0, 1, 0).applyQuaternion(this.turned);
    this.length = Math.max(0.1, max - min);
    this.origin = -min / this.length;
    this.ends = [min, max].map((y, i) => {
      const end = at.clone().addScaledVector(this.lay, y);
      return [end, end.clone().addScaledVector(velocity, -STEP).addScaledVector(LINE.set(0, 1, 0), i * TUMBLE * STEP)];
    });
  }

  update(dt: number): void {
    if (this.time < FALLS_FOR) for (let t = 0; t < Math.min(dt, 0.1); t += STEP) this.step();
    this.time += dt;
    this.draw();
  }

  /** Back in the hand. */
  restore(): void {
    this.prop.position.copy(this.held.position);
    this.prop.quaternion.copy(this.held.quaternion);
  }

  private step(): void {
    for (const [p, old] of this.ends) {
      LINE.subVectors(p, old);
      old.copy(p);
      p.add(LINE);
      p.y -= GRAVITY * STEP * STEP;
    }
    const [[a], [b]] = this.ends;
    LINE.subVectors(b, a);
    LINE.multiplyScalar((LINE.length() - this.length) / Math.max(LINE.length(), 1e-5) / 2);
    a.add(LINE);
    b.sub(LINE);
    for (const [p, old] of this.ends) this.rest(p, old);
  }

  private rest(p: Vector3, old: Vector3): void {
    const floor = this.ground(p.x, p.z, p.y) + THICK;
    if (p.y >= floor) return;
    const fall = p.y - old.y;
    p.y = floor;
    old.set(p.x - (p.x - old.x) * SLIDE, floor + Math.min(0, fall) * BOUNCE, p.z - (p.z - old.z) * SLIDE);
  }

  private draw(): void {
    const { prop } = this;
    const [[a], [b]] = this.ends;
    prop.parent!.updateWorldMatrix(true, false);
    prop.position.copy(prop.parent!.worldToLocal(PLACE.lerpVectors(a, b, this.origin)));
    NOW.setFromUnitVectors(this.lay, LINE.subVectors(b, a).normalize()).multiply(this.turned);
    prop.quaternion.copy(prop.parent!.getWorldQuaternion(new Quaternion()).invert().multiply(NOW));
  }
}

/** How far the prop reaches along its own Y from where it is held. */
function extent(prop: Object3D): { min: number; max: number } {
  const box = new Box3();
  prop.updateWorldMatrix(true, true);
  const toOwn = prop.matrixWorld.clone().invert();
  prop.traverse((o) => {
    const { geometry } = o as Object3D & { geometry?: { boundingBox: Box3 | null; computeBoundingBox(): void } };
    if (!geometry) return;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    box.union(geometry.boundingBox!.clone().applyMatrix4(o.matrixWorld.clone().premultiply(toOwn)));
  });
  return box.isEmpty() ? { min: 0, max: 0.5 } : { min: box.min.y, max: box.max.y };
}
