// The sword arm. A clip cuts at nobody in particular, over a man's head or past his shoulder: round the moment of contact
// the arm is turned until the blade crosses him. Out of a fight, a drawn blade is kept clear of his own legs.
import { Box3, Matrix4, type Mesh, type Object3D, Quaternion, Vector3 } from 'three';
import type { Cut, Span } from '../core/types';
import type { Limb } from './ik';
import { BLADE_IN_HAND, SPEAR_IN_HAND, TALWAR_IN_HAND } from './template';

/** From the fist to the blade's tip, m (the player's talwar). */
const LENGTH = 0.8;

/** A blade carried with its tip this low (m over his feet) is turned to point ahead, a little outward (rad), at this rate, 1/s. */
const LOW = { full: 0.85, none: 1.15 } as const;
const OUTWARD = 0.12;
const TURNS = 9;
/** Fastest a turned arm goes back to its clip, rad/s. */
const LETS_GO = 6;
/**
 * A cut turns at most this far to meet its man, rad, and stops this far short of the middle of what it goes for, m. It
 * meets him with no part of the blade nearer the grip than `from` of its length.
 */
const SEEK = { most: 0.9, skin: 0.05, from: 0.35 } as const;
/**
 * Two blades that meet stay together this long, then come apart over this, s. Both lie right on the point, anywhere
 * along them from the guard outward (steel may meet close to the hilt, where a cut into a man does not land), and the
 * arm turns farther for it: a guard carries his blade down to meet a cut at his legs.
 */
const MET = { held: 0.08, fall: 0.2, most: 2, skin: 0, from: 0.1 } as const;
/** A blade is looked along in steps of this share of its length. */
const SHARE_STEP = 0.02;
/** How far a blade may be turned for a point, how short of it it stops, and how near the grip it may meet it. */
interface Reach { most: number; skin: number; from: number }
/** A drawn sword or a spear stills that arm to about a quarter of an empty one's swing: this much of the clip's, the rest
 * where the arm has lately been, followed at this rate, 1/s. */
const CARRIED = { swing: 0.15, follow: 1, takes: 6 } as const;

const UP = new Vector3(0, 1, 0);
const GRIP = new Vector3();
const ALONG = new Vector3();
const ACROSS = new Vector3();
const SHOULDER = new Vector3();
const TIP = new Vector3();
const POINT = new Vector3();
const TARGET = new Vector3();
const TURN = new Quaternion();
const ABOUT = new Quaternion();
const PARENT = new Quaternion();
const NONE = new Quaternion();

export class BladeArm {
  private readonly drawn: Object3D | undefined;
  private readonly dagger: Object3D | undefined;
  private readonly spear: Object3D | undefined;
  /** How far each blade reaches from its grip, m, measured when first wanted. */
  private readonly lengths = new Map<Object3D, number>();
  private turned = 0;
  /** How far the arm is being carried rather than swung, 0..1, and where its two bones have lately been. */
  private carried = 0;
  private readonly lately = [new Quaternion(), new Quaternion()] as const;
  /** The turn the arm has now toward a man, and the whole of it that would lay the blade on him, in his own frame. */
  private readonly sought = new Quaternion();
  private readonly full = new Quaternion();
  /** The cut's weight in the frame before. */
  private weight = 0;
  private dropped = false;
  /** Where his blade has met another's, and how long ago, s. */
  private met: { at: Vector3; since: number } | null = null;
  /** No cut of his own was under way on the last frame. */
  private free = true;

  /** Null when the hand has no fingers to hold a sword with. */
  static of(limb: Limb): BladeArm | null {
    const side = limb.end.name.slice(-2);
    const [index, pinky] = ['index_01', 'pinky_01'].map((n) => limb.end.getObjectByName(n + side));
    return index && pinky ? new BladeArm(limb, index, pinky) : null;
  }

  private constructor(
    private readonly limb: Limb, private readonly index: Object3D, private readonly pinky: Object3D,
  ) {
    this.drawn = limb.end.getObjectByName(TALWAR_IN_HAND);
    this.dagger = limb.end.getObjectByName(BLADE_IN_HAND);
    this.spear = limb.end.getObjectByName(SPEAR_IN_HAND);
  }

  /**
   * Turns the whole arm at the shoulder so that the blade crosses the cut's point, as far as its weight says: the elbow
   * and the grip stay as the clip has them. A cut broken off (he rolls away as it lands) lets go over a few frames.
   */
  seek(root: Object3D, own: Cut | undefined, dt: number): void {
    const idle = !own || own.weight <= 0;
    // A new swing of his own takes the arm from where two blades last met.
    if (this.free && !idle) this.met = null;
    this.free = idle;
    const meeting = this.meeting(dt);
    const cut = meeting ?? own;
    if (!cut || cut.weight <= 0) this.dropped = false;
    const weight = cut && !this.dropped ? cut.weight : 0;
    // The turn is worked out as the blade comes in and while it is on him; on the way out it only unwinds.
    if (cut && weight > 0 && weight >= this.weight) this.toward(root, cut.at, meeting ? MET : SEEK, this.full);
    this.weight = weight;
    if (weight > 0) this.sought.identity().slerp(this.full, weight);
    else this.sought.rotateTowards(NONE, LETS_GO * dt);
    this.turnArm(root, this.sought);
  }

  /** Turns the posed arm by `turn`, which is in his own frame. */
  private turnArm(root: Object3D, turn: Quaternion): void {
    if (turn.angleTo(NONE) < 1e-4) return;
    const { root: shoulder } = this.limb;
    // How the shoulder's parent lies in his frame, from the turns between them: read in the world, his girth skews it.
    ABOUT.identity();
    for (let bone = shoulder.parent; bone && bone !== root; bone = bone.parent) ABOUT.premultiply(bone.quaternion);
    shoulder.quaternion.premultiply(TURN.copy(ABOUT).invert().multiply(turn).multiply(ABOUT));
    shoulder.updateMatrixWorld(true);
  }

  /**
   * His blade and another's have met at `at`: there it is at once and for a moment after, whatever his own cut was
   * going for. At once, because he may have been posed for this frame already, and it is this frame that is held.
   */
  meet(root: Object3D, at: Vector3): void {
    this.met = { at, since: 0 };
    this.dropped = false;
    this.toward(root, at, MET, this.full);
    this.turnArm(root, this.full);
  }

  /** The cut that holds him to where the blades met, while it does. */
  private meeting(dt: number): Cut | undefined {
    const { met } = this;
    if (!met) return undefined;
    const weight = Math.min(1, 1 - (met.since - MET.held) / MET.fall);
    met.since += dt;
    if (weight > 0) return { at: met.at, weight };
    this.met = null;
    this.dropped = true;
    return undefined;
  }

  /** Lets go of the cut under way, and does not take it up again. */
  drop(): void {
    this.dropped = true;
  }

  /** What the blade in his hand reaches from his shoulder, as he is posed; null with none out. */
  span(): Span | null {
    const blade = this.held();
    if (!blade) return null;
    this.lay(blade);
    const shoulder = this.limb.root.getWorldPosition(new Vector3());
    let [near, far] = [Infinity, 0];
    for (let share: number = MET.from; share <= 1.001; share += SHARE_STEP) {
      const away = ACROSS.copy(GRIP).lerp(TIP, share).distanceTo(shoulder);
      [near, far] = [Math.min(near, away), Math.max(far, away)];
    }
    return { shoulder, near, far };
  }

  /** The blade he has out. */
  private held(): Object3D | undefined {
    return [this.drawn, this.dagger].find((blade) => blade?.visible);
  }

  /** Sets GRIP and TIP to the two ends of `blade`, in the world. */
  private lay(blade: Object3D): void {
    blade.getWorldPosition(GRIP);
    blade.localToWorld(TIP.set(0, this.lengthOf(blade), 0));
  }

  /**
   * The turn, in his own frame, that brings the blade in his hand onto `at`, `skin` short of it and no nearer the grip
   * than `from` of its length, turning no farther than `most`; none with no blade out.
   */
  private toward(root: Object3D, at: Vector3, { most, skin, from }: Reach, out: Quaternion): void {
    out.identity();
    const blade = this.held();
    if (!blade) return;
    this.limb.root.getWorldPosition(SHOULDER);
    this.lay(blade);
    TARGET.copy(at);
    // All of it in his own frame, where he is no wider than he is tall: a turn worked out across that would miss.
    for (const point of [SHOULDER, GRIP, TIP, TARGET]) root.worldToLocal(point);
    // The part of the blade that is as far from his shoulder as the man is can be laid on him; past reach, the tip.
    const away = SHOULDER.distanceTo(TARGET) - skin;
    let off = Infinity;
    for (let share: number = from; share <= 1.001; share += SHARE_STEP) {
      const miss = Math.abs(ACROSS.copy(GRIP).lerp(TIP, share).distanceTo(SHOULDER) - away);
      if (miss >= off) continue;
      off = miss;
      POINT.copy(ACROSS);
    }
    TURN.setFromUnitVectors(POINT.sub(SHOULDER).normalize(), TARGET.sub(SHOULDER).normalize());
    out.slerp(TURN, Math.min(1, most / Math.max(TURN.angleTo(NONE), 1e-6)));
  }

  private lengthOf(blade: Object3D): number {
    let length = this.lengths.get(blade);
    if (length === undefined) this.lengths.set(blade, (length = reachOf(blade)));
    return length;
  }

  /** Stills the arm that carries a drawn sword or a spear while he walks or runs (`striding`). */
  carry(striding: boolean, dt: number): void {
    const wanted = striding && (this.drawn?.visible || this.spear?.visible) ? 1 : 0;
    this.carried += (wanted - this.carried) * (1 - Math.exp(-CARRIED.takes * dt));
    [this.limb.root, this.limb.mid].forEach((bone, i) => {
      const lately = this.lately[i];
      if (this.carried < 1e-3) lately.copy(bone.quaternion);
      else bone.quaternion.slerp(lately.slerp(bone.quaternion, 1 - Math.exp(-CARRIED.follow * dt)), (1 - CARRIED.swing) * this.carried);
    });
    if (this.carried >= 1e-3) this.limb.root.updateMatrixWorld(true);
  }

  /**
   * Out of a fight the arms swing as if empty, and a drawn sword would go through his own coat: the forearm turns until
   * the blade points ahead. `atEase` is false while a move has the arm.
   */
  bear(root: Object3D, atEase: boolean, dt: number): void {
    const wanted = atEase && this.drawn?.visible ? this.inward(root) : 0;
    this.turned += (wanted - this.turned) * (1 - Math.exp(-TURNS * dt));
    if (Math.abs(this.turned) < 1e-3) return;
    const { end } = this.limb;
    end.getWorldQuaternion(TURN).premultiply(ABOUT.setFromAxisAngle(UP, this.turned));
    end.quaternion.copy(end.parent!.getWorldQuaternion(PARENT).invert().multiply(TURN));
    end.updateMatrixWorld(true);
  }

  /** How far a low blade must turn about the vertical to point ahead, rad; 0 when it already points ahead or outward. */
  private inward(root: Object3D): number {
    this.index.getWorldPosition(ALONG).sub(this.pinky.getWorldPosition(ACROSS)).normalize();
    const tip = this.limb.end.getWorldPosition(GRIP).y + ALONG.y * LENGTH - root.position.y;
    const low = Math.min(1, Math.max(0, (LOW.none - tip) / (LOW.none - LOW.full)));
    ALONG.applyQuaternion(TURN.copy(root.quaternion).invert());
    // The sword is in his right hand (-X): a way to his left is inward.
    return -Math.max(0, Math.atan2(ALONG.x, Math.max(0, ALONG.z)) + OUTWARD) * low;
  }
}

/** The far end of a blade up its own +Y, from its grip, m. */
function reachOf(blade: Object3D): number {
  blade.updateWorldMatrix(true, true);
  const inverse = new Matrix4().copy(blade.matrixWorld).invert();
  const box = new Box3();
  blade.traverse((part) => {
    const { geometry } = part as Mesh;
    if (!geometry) return;
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox!.clone().applyMatrix4(new Matrix4().multiplyMatrices(inverse, part.matrixWorld)));
  });
  return Math.max(0, box.max.y);
}
