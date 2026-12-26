// Keeps feet where they were put. A foot that lands stays on that spot of ground (a stair, a kerb, the street) until
// the clip lifts it; when the body turns or is shoved away from it, he takes a step. The hips follow the lower foot.
import { Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { type Limb, solveTwoBone } from '../ik';
import { FightSteps, type Paw, placesOf, shoe } from './fightSteps';
import type { SolidAt } from './limp';
import { LUNGE, type Lunge, LungeFeet } from './lunge';
import { Sole } from './sole';

/** Height of the ground at (x, z), looking no higher than `y`. */
export type GroundAt = (x: number, z: number, y: number) => number;

export const FEET = {
  /** A ball of the foot this close to its resting height, and this slow over the ground, is standing on it: m, m/s. */
  contact: 0.045,
  still: 0.45,
  /** Below this speed there is always a foot on the ground, m/s; the other passes over it at least this high, m. */
  walks: 2.4,
  clears: 0.035,
  /** How far the body may move off a planted foot before he has to step, m: standing, and on the move. */
  slackStanding: 0.17,
  slackMoving: 0.13,
  /** Standing, a foot waits for the other to finish its step until the body is so many times that far off it. */
  torn: 3.5,
  /** Setting off he pushes from the foot he stands on: for so long it may stay behind this far, s and m. */
  settingOff: 0.12,
  slackSettingOff: 0.22,
  /** Slower than this he runs no more: he comes down until a foot is on the ground, fully so at a walk, m/s, and how fast, 1/s. */
  lands: 3.4,
  sinks: 16,
  /** The step he then takes: seconds and height, m. */
  stepTime: 0.2,
  /** The same at a walk, where the ground does not wait for him, s. */
  stepWalking: 0.15,
  stepLift: 0.07,
  /** From this share of the step on the foot is on the ground and moves no more. */
  touches: 0.9,
  /** The same while the other foot is off the ground too, m. */
  stepLow: 0.03,
  /** Ground higher or lower than this against the body is not something to stand on, m. */
  reach: 0.5,
  /** How fast a swinging foot finds the height of the next stair, a lifted foot forgets its spot, and the hips settle, 1/s. */
  riseFollow: 16,
  slipFollow: 11,
  hipFollow: 14,
  /** The hips glide over a kerb or stair the body hops up in one frame, 1/s; bigger hops than this are not stairs, m. */
  glide: 11,
  biggestStair: 0.6,
  /** How fast the feet take hold when he lands and let go when he leaves the ground, 1/s. */
  hold: 14,
  /** The toes end this far past the ball of the foot, m; a foot is drawn back from a wall by up to `drawn`, at `clear`, 1/s. */
  toes: 0.1,
  drawn: 0.4,
  clear: 30,
  /** Share of the lower foot's drop the hips follow. */
  hipShare: 0.8,
  /** They also come down for a leg too short for its spot, by at most this, m; stretched to this share of its length a leg is at its end. */
  crouch: 0.12,
  straight: 0.99,
} as const;

interface Foot {
  readonly limb: Limb;
  readonly ball: Object3D;
  /** Height of the ball of the foot over the ground when standing flat, m. */
  readonly resting: number;
  readonly sole: Sole;
  /** Hip to ankle with the knee all but straight, m. */
  readonly leg: number;
  held: boolean;
  /** Let go because the body left it behind: it must be lifted before it can plant again. */
  spent: boolean;
  readonly spot: Vector3;
  /** From where the clip has the foot to where it is shown (ground plane). */
  readonly slip: Vector3;
  readonly stepFrom: Vector3;
  /** Where the ball of the foot was last shown (ground plane). */
  readonly at: Vector3;
  /** Progress of a corrective step, 0..1; 1 when none is under way, and how high it goes, m. */
  step: number;
  stepHigh: number;
  rise: number;
  /** Extra height while it hurries after a body that left it behind, m. */
  lift: number;
  /** How far it is moved up (or down) for its sole to stand on the ground, m. */
  settled: number;
  /** How far it is drawn back out of a wall ahead, m. */
  drawn: number;
  /** Where the clip had the ball of the foot last frame, in the body's own frame. */
  readonly lastBall: Vector3;
  readonly goal: Vector3;
  /** How far off the ground its sole is without a step or a lift, m. */
  above: number;
}

const ANKLE = new Vector3();
const BALL = new Vector3();
const KNEE = new Vector3();
const AWAY = new Vector3();
const TURN = new Quaternion();
const PARENT = new Quaternion();
const SOLES = [new Quaternion(), new Quaternion()];
const AS_SHOWN = new Matrix4();

export class Feet {
  private readonly feet: readonly Foot[];
  private grip = 0;
  private hips = 0;
  private glide = 0;
  /** How far he is let down because neither foot was on the ground, m. */
  private sunk = 0;
  /** How far his hips are up to keep a clip's soles out of the ground, m. */
  private cleared = 0;
  private lastFloor = 0;
  /** How long ago he stood, s. */
  private moving = 0;
  private readonly lastAt = new Vector3();
  private fresh = true;
  private readonly lunging = new LungeFeet();
  private readonly fightSteps = new FightSteps();
  /** Hears of each step of a fighter's footwork as it lands. */
  stepped: ((foot: 'left' | 'right') => void) | null = null;

  /** Null when the skeleton has no legs this can work on. The root must be standing at rest, its soles `sole` m over its origin. */
  static of(root: Object3D, sole: number): Feet | null {
    root.updateMatrixWorld(true);
    const floor = root.getWorldPosition(ANKLE).y + sole;
    const feet = (['l', 'r'] as const).map((side) => {
      const [thigh, calf, foot, ball] = ['thigh', 'calf', 'foot', 'ball'].map((n) => root.getObjectByName(`${n}_${side}`));
      if (!thigh || !calf || !foot || !ball) return null;
      const resting = ball.getWorldPosition(BALL).y - floor;
      const at = [thigh, calf, foot].map((bone) => bone.getWorldPosition(new Vector3()));
      const leg = (at[0].distanceTo(at[1]) + at[1].distanceTo(at[2])) * FEET.straight;
      return {
        limb: { root: thigh, mid: calf, end: foot }, ball, resting, sole: new Sole(foot, ball, floor), leg, held: false, spent: false, step: 1, stepHigh: 0, rise: 0, lift: 0, settled: 0, drawn: 0,
        spot: new Vector3(), slip: new Vector3(), stepFrom: new Vector3(), at: new Vector3(), lastBall: new Vector3(), goal: new Vector3(), above: 0,
      };
    });
    const pelvis = root.getObjectByName('pelvis');
    return pelvis && feet[0] && feet[1] ? new Feet(root, pelvis, [feet[0], feet[1]]) : null;
  }

  private constructor(private readonly root: Object3D, private readonly pelvis: Object3D, feet: readonly Foot[]) {
    this.feet = feet;
  }

  /** The body was put somewhere else: nothing it stood on counts any more. */
  forget(): void {
    this.fresh = true;
    this.hips = this.glide = this.grip = this.sunk = 0;
    for (const foot of this.feet) {
      foot.held = foot.spent = false;
      foot.step = 1;
      foot.rise = foot.lift = foot.settled = foot.drawn = 0;
      foot.slip.set(0, 0, 0);
    }
  }

  /**
   * After the pose is on the skeleton and its matrices are up to date. `unposed` takes a world point of the shown pose
   * back to where the clip alone had it (posture must not drag the feet); `standing` is false in the air or on the floor.
   * Toes are kept out of what `solid` reports.
   */
  plant(
    dt: number, ground: GroundAt, solid: SolidAt, unposed: Matrix4, standing: boolean, speed: number, told: Lunge | null = null,
    fighting = false,
  ): void {
    if (this.fresh || !standing) this.lunging.drop();
    const lunge = this.fresh || !standing ? null : this.lunging.follow(told, dt);
    this.follow(dt, this.root.position.y, standing);
    const paws = this.footwork(dt, unposed, speed, fighting && standing && !lunge);
    if (this.grip > 0.01) this.stand(dt, ground, solid, unposed, speed, lunge, paws);
    this.riseClear(dt, ground, standing);
  }

  /**
   * Pushing off into a roll or a climb, his feet belong to the clip, but it must not press them into the ground: his hips
   * rise instead, and come back as he leaves it.
   */
  private riseClear(dt: number, ground: GroundAt, standing: boolean): void {
    const { x, y, z } = this.root.position;
    this.cleared -= this.cleared * follow(FEET.glide, dt);
    if (!standing && Math.abs(ground(x, z, y + FEET.reach) - y) <= FEET.contact) {
      this.cleared = Math.max(this.cleared, y - Math.min(...this.feet.map((foot) => foot.sole.lowest(AS_SHOWN))));
    }
    if (this.cleared > 1e-4) this.shiftHips(this.cleared);
  }

  /** A blow has driven him toward (x, z), unit: if he has a fighter's feet, one goes `reach` m to catch him. */
  catch(x: number, z: number, reach: number): void {
    this.fightSteps.catch(x, z, reach);
  }

  /** Where a fighter's footwork has each foot this frame; null when his feet are a walker's. */
  private footwork(dt: number, unposed: Matrix4, speed: number, fighting: boolean): readonly [Paw, Paw] | null {
    if (!fighting) {
      this.fightSteps.drop();
      return null;
    }
    const places = placesOf(this.feet, unposed, this.fresh);
    return this.fightSteps.follow(dt, places, speed, (foot) => this.stepped?.(foot));
  }

  private stand(
    dt: number, ground: GroundAt, solid: SolidAt, unposed: Matrix4, speed: number, lunge: Lunge | null, paws: readonly [Paw, Paw] | null,
  ): void {
    let lowest = 0;
    this.moving = speed < FEET.still ? 0 : this.moving + dt;
    this.feet.forEach((foot, i) => {
      this.track(foot, dt, ground, unposed, speed, lunge, paws?.[i] ?? null);
      this.drawBack(foot, dt, solid);
      SOLES[i].copy(foot.limb.end.getWorldQuaternion(TURN)).premultiply(PARENT.setFromRotationMatrix(unposed));
      lowest = Math.min(lowest, foot.rise + Math.min(0, foot.settled));
    });
    const short = Math.max(...this.feet.map((foot) => (foot.held ? this.shortOf(foot) : 0)));
    this.hips += (lowest * FEET.hipShare - Math.min(FEET.crouch, short) - this.hips) * follow(FEET.hipFollow, dt);
    this.sink(dt, speed);
    this.shiftHips((this.hips + this.glide - this.sunk) * this.grip);
    this.feet.forEach((foot, i) => this.reach(foot, SOLES[i]));
    this.lastAt.copy(this.root.position);
    this.fresh = false;
  }

  /** Slowing down from a run, the clips blend into a pose with both feet in the air: he comes down until one of them stands. */
  private sink(dt: number, speed: number): void {
    const share = Math.min(1, Math.max(0, (FEET.lands - speed) / (FEET.lands - FEET.walks)));
    const hovers = Math.min(...this.feet.map((foot) => foot.above));
    this.sunk += (hovers * share - this.sunk) * follow(FEET.sinks, dt);
    for (const foot of this.feet) foot.goal.y -= Math.min(this.sunk, foot.above);
  }

  /** How far his hips are too high for this leg to reach its goal, m. */
  private shortOf({ limb, leg, goal }: Foot): number {
    limb.root.getWorldPosition(AWAY);
    const aside = Math.min(leg, Math.hypot(goal.x - AWAY.x, goal.z - AWAY.z));
    return Math.max(0, AWAY.y - goal.y - Math.sqrt(leg * leg - aside * aside));
  }

  /** Eases the hold on the ground in and out, and lets the hips lag behind a stair the body has just hopped up. */
  private follow(dt: number, floor: number, standing: boolean): void {
    const hop = floor - this.lastFloor;
    this.lastFloor = floor;
    if (standing && !this.fresh && Math.abs(hop) > 0.04 && Math.abs(hop) < FEET.biggestStair) this.glide -= hop;
    this.glide -= this.glide * follow(FEET.glide, dt);
    this.grip = standing ? Math.min(1, this.grip + FEET.hold * dt) : Math.max(0, this.grip - FEET.hold * dt);
    if (this.grip === 0 && !this.fresh) this.forget();
  }

  /** Decides where one foot goes this frame: on its spot, on its way to a new one, or with the clip. */
  private track(foot: Foot, dt: number, ground: GroundAt, unposed: Matrix4, speed: number, lunge: Lunge | null, paw: Paw | null): void {
    const { root } = this;
    foot.limb.end.getWorldPosition(ANKLE).applyMatrix4(unposed);
    foot.ball.getWorldPosition(BALL).applyMatrix4(unposed);
    const pace = this.fresh || dt <= 0 ? 0 : this.stray(foot) / dt;
    const down = lunge ? this.throwInto(foot, lunge) : paw ? shoe(foot, paw, BALL) : this.keep(foot, pace, dt, speed);
    foot.at.copy(BALL).add(foot.slip);
    const height = ground(foot.at.x, foot.at.z, root.position.y + FEET.reach) - root.position.y;
    const rise = Math.abs(height) < FEET.reach ? height : 0;
    foot.rise += (rise - foot.rise) * (this.fresh ? 1 : follow(FEET.riseFollow, dt));
    const lift = foot.spent ? FEET.stepLift : down || lunge || speed > FEET.walks ? 0 : Math.max(0, FEET.clears - Math.max(0, foot.above - this.sunk));
    foot.lift += (lift - foot.lift) * follow(FEET.riseFollow, dt);
    foot.goal.copy(ANKLE).add(foot.slip);
    foot.goal.y += this.settle(foot, dt, unposed) + foot.rise + foot.lift + Math.sin(foot.step * Math.PI) * foot.stepHigh;
  }

  /** A foot of a man who throws himself into a cut; true while it stands. */
  private throwInto(foot: Foot, lunge: Lunge): boolean {
    foot.slip.copy(foot.at);
    foot.step = this.lunging.move(foot === this.feet[0] ? 0 : 1, lunge, foot.slip, BALL, this.shortOf(foot));
    foot.stepHigh = LUNGE.lift;
    foot.held = foot.step >= 1;
    foot.spent = false;
    foot.slip.sub(BALL).setY(0);
    foot.spot.copy(BALL).add(foot.slip);
    return foot.held;
  }

  /** A foot that walks, stands, or steps after the body; true while the clip has it on the ground. */
  private keep(foot: Foot, pace: number, dt: number, speed: number): boolean {
    const other = foot === this.feet[0] ? this.feet[1] : this.feet[0];
    // Once he stands, a foot stays put while the clip shuffles it: he steps to the new spot instead of sliding there.
    const still = speed < FEET.still;
    const over = BALL.y - this.root.position.y - foot.resting;
    const stands = still || this.moving < FEET.settingOff || pace < FEET.still + speed * 0.3 || (speed < FEET.walks && !other.held);
    const down = over - this.sunk < FEET.contact && stands;
    if (still) foot.spent = false;
    if (!down) foot.held = foot.spent = false;
    else if (!foot.held && !foot.spent && foot.step >= FEET.touches) {
      foot.held = true;
      // A step ends where the foot was last shown: where the clip has it by now, it would scrape along for a frame.
      if (foot.step >= 1) foot.spot.copy(BALL).add(foot.slip);
    }
    this.slide(foot, other, dt, speed);
    if (!foot.held && foot.step < 1) foot.spot.copy(BALL).add(foot.slip);
    return down;
  }

  /** How far the clip and his travel, but not his turning, moved the ball of the foot this frame: a pivoting foot still stands. */
  private stray(foot: Foot): number {
    const { position, quaternion } = this.root;
    AWAY.copy(BALL).sub(position).applyQuaternion(TURN.copy(quaternion).invert());
    const by = AWAY.clone().sub(foot.lastBall).applyQuaternion(quaternion).add(position).sub(this.lastAt);
    foot.lastBall.copy(AWAY);
    return Math.hypot(by.x, by.z);
  }

  /** The clip was made for other shoes: how far to move the foot so that its sole is not in the floor, nor over it while it stands. */
  private settle(foot: Foot, dt: number, unposed: Matrix4): number {
    const gap = this.root.position.y - foot.sole.lowest(unposed);
    const wanted = foot.held ? Math.max(gap, -FEET.contact) : Math.max(0, gap);
    foot.settled += (wanted - foot.settled) * (this.fresh ? 1 : follow(FEET.riseFollow, dt));
    foot.settled = Math.max(foot.settled, gap);
    foot.above = foot.settled - gap;
    return foot.settled;
  }

  /** Toes do not go through a wall: the foot is drawn back until they are clear of it. Low things he can step on do not count. */
  private drawBack(foot: Foot, dt: number, solid: SolidAt): void {
    const { x, y, z } = this.root.position;
    const ahead = AWAY.set(0, 0, 1).applyQuaternion(this.root.quaternion);
    const toe = (BALL.x + foot.slip.x - x) * ahead.x + (BALL.z + foot.slip.z - z) * ahead.z + FEET.toes;
    const [sideX, sideZ] = [BALL.x + foot.slip.x - ahead.x * (toe - FEET.toes), BALL.z + foot.slip.z - ahead.z * (toe - FEET.toes)];
    let over = 0;
    while (over < FEET.drawn && toe - over > 0 && solid(sideX + ahead.x * (toe - over), y + FEET.reach, sideZ + ahead.z * (toe - over))) over += 0.02;
    foot.drawn += (over - foot.drawn) * (this.fresh ? 1 : follow(FEET.clear, dt));
    foot.goal.addScaledVector(ahead, -foot.drawn);
  }

  private slide(foot: Foot, other: Foot, dt: number, speed: number): void {
    if (foot.step < 1) {
      foot.step = Math.min(1, foot.step + dt / (speed > FEET.still ? FEET.stepWalking : FEET.stepTime));
      if (!foot.held) {
        const way = Math.min(1, foot.step / FEET.touches);
        foot.slip.copy(foot.stepFrom).multiplyScalar(1 - way * way * (3 - 2 * way));
        return;
      }
    }
    if (!foot.held) {
      foot.slip.multiplyScalar(1 - follow(FEET.slipFollow, dt));
      return;
    }
    foot.slip.copy(foot.spot).sub(BALL).setY(0);
    const moving = speed > FEET.still;
    const slack = !moving ? FEET.slackStanding : this.moving < FEET.settingOff ? FEET.slackSettingOff : FEET.slackMoving;
    const strayed = foot.slip.length() / slack;
    if (strayed <= 1) return;
    // One foot at a time, unless he is being torn off both.
    if (!moving && other.step < 1 && strayed < FEET.torn) return;
    foot.held = false;
    foot.spent = speed > FEET.walks;
    if (foot.spent) return;
    foot.stepFrom.copy(foot.slip);
    foot.step = 0;
    foot.stepHigh = other.held || !moving ? FEET.stepLift : FEET.stepLow;
  }

  private shiftHips(by: number): void {
    if (Math.abs(by) < 1e-4) return;
    this.pelvis.getWorldPosition(AWAY);
    AWAY.y += by;
    this.pelvis.position.copy(this.pelvis.parent!.worldToLocal(AWAY));
    this.pelvis.updateMatrixWorld(true);
  }

  /** Bends the leg so the ankle reaches its goal with the sole as the clip had it. */
  private reach({ limb, goal }: Foot, sole: Quaternion): void {
    limb.end.getWorldPosition(ANKLE);
    ANKLE.lerp(goal, this.grip);
    limb.mid.getWorldPosition(KNEE);
    KNEE.add(AWAY.set(0, 0, 0.35).applyQuaternion(this.root.quaternion));
    solveTwoBone(limb, ANKLE, KNEE);
    limb.end.parent!.getWorldQuaternion(PARENT).invert();
    limb.end.quaternion.slerp(PARENT.multiply(sole), this.grip);
    limb.end.updateMatrixWorld(true);
  }
}

function follow(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt);
}
