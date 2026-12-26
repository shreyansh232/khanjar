// A fighter's footwork: each foot stands where it was put until its place in the stance has gone from it, then takes
// one quick step to where that place will be. One foot follows the other, so he is never caught between them and his
// feet never cross, and a standing foot does not move at all.
import { type Matrix4, type Object3D, Vector3 } from 'three';

export const STEP = {
  /** A foot steps once its place is this far from where it stands, standing and on the move, m. */
  slack: 0.17,
  moving: 0.05,
  /** A step takes as long as he takes to travel `stride` m, within these, s. */
  stride: 0.2,
  longest: 0.18,
  shortest: 0.1,
  /** It goes where its place will be this share of a step after it lands. */
  beyond: 0.25,
  /** The foot that leads the way he goes moves first: this share of its lead counts as being left behind. */
  leads: 0.5,
  /** How high a stepping foot goes, m. */
  lift: 0.05,
  /**
   * The other foot waits for the first to come down, unless its own place is this far off it, m. Going faster than
   * `brisk`, m/s, it starts when the first is `overlap` through its step.
   */
  torn: 0.4,
  brisk: 1.5,
  overlap: 0.8,
  /** Slower than this he stands, m/s. */
  still: 0.45,
  /** How fast the pace of a foot's place is taken up, 1/s. */
  paceFollow: 14,
  /** The step that catches him after a blow takes this long, and the foot then stays where it landed this long, s. */
  catching: 0.16,
  rests: 0.35,
} as const;

/** What the footwork reads and writes of a foot as feet.ts keeps it. */
export interface WornFoot {
  readonly ball: Object3D;
  /** Where the ball of the foot was last shown (ground plane). */
  readonly at: Vector3;
  readonly slip: Vector3;
  readonly spot: Vector3;
  held: boolean;
  spent: boolean;
  step: number;
  stepHigh: number;
}

export interface FootPlace {
  /** Where the stance has the ball of the foot now, and where it was last shown: world, ground plane. */
  readonly home: Vector3;
  readonly shown: Vector3;
}

export interface Paw {
  /** Where the ball of the foot stands, or is on its way (ground plane). */
  readonly spot: Vector3;
  /** Progress of its step; 1: down. */
  through: number;
}

interface Foot extends Paw {
  readonly from: Vector3;
  readonly home: Vector3;
  /** How its place in the stance is moving, m/s. */
  readonly pace: Vector3;
  /** Seconds the step under way takes. */
  takes: number;
  /** How far past its place the step under way goes: a foot thrown out to catch him. */
  readonly past: Vector3;
  /** Seconds it still stands where it caught him. */
  rest: number;
}

/**
 * The places of both feet: `unposed` takes a point of the shown pose back to where the clip had it, and feet `newly`
 * given to the footwork are where the clip has them.
 */
export function placesOf(feet: readonly WornFoot[], unposed: Matrix4, newly: boolean): [FootPlace, FootPlace] {
  const places = feet.map((foot): FootPlace => {
    const home = foot.ball.getWorldPosition(new Vector3()).applyMatrix4(unposed);
    return { home, shown: newly ? home : foot.at };
  });
  return [places[0], places[1]];
}

/** Gives a foot the place its footwork has for it, `ball` where the clip has it; true while it stands. */
export function shoe(foot: WornFoot, { spot, through }: Paw, ball: Vector3): boolean {
  foot.held = through >= 1;
  foot.spent = false;
  foot.step = through;
  foot.stepHigh = STEP.lift;
  foot.slip.copy(spot).sub(ball).setY(0);
  foot.spot.copy(spot);
  return foot.held;
}

const GOAL = new Vector3();
const OFF = new Vector3();

export class FightSteps {
  private readonly feet: readonly [Foot, Foot];
  private fresh = true;
  /** Where a blow has thrown him and no foot has gone yet (ground plane, m); zero with none. */
  private readonly thrown = new Vector3();

  constructor() {
    const foot = (): Foot => ({
      spot: new Vector3(), from: new Vector3(), home: new Vector3(), pace: new Vector3(), past: new Vector3(), through: 1, takes: STEP.longest, rest: 0,
    });
    this.feet = [foot(), foot()];
  }

  /** A blow has driven him toward (x, z), unit: the foot on that side goes `reach` m farther to take his weight. */
  catch(x: number, z: number, reach: number): void {
    this.thrown.set(x, 0, z).multiplyScalar(reach);
  }

  /** Something else has his feet: when he fights again they start from where they are then. */
  drop(): void {
    this.fresh = true;
    this.thrown.set(0, 0, 0);
  }

  /** Moves both feet on by `dt`; he travels at `speed` m/s. `landed` hears of each step as it ends. */
  follow(dt: number, places: readonly [FootPlace, FootPlace], speed: number, landed: (foot: 'left' | 'right') => void): readonly [Paw, Paw] {
    this.feet.forEach((foot, i) => {
      const { home, shown } = places[i];
      if (this.fresh) this.adopt(foot, home, shown);
      else if (dt > 0) foot.pace.lerp(OFF.copy(home).sub(foot.home).setY(0).divideScalar(dt), rate(STEP.paceFollow, dt));
      foot.home.copy(home);
      foot.rest = Math.max(0, foot.rest - dt);
      if (foot.through < 1) this.swing(foot, dt, () => landed(i === 0 ? 'left' : 'right'));
    });
    this.fresh = false;
    if (this.thrown.lengthSq() > 0) this.stumble();
    else this.lift(speed);
    return this.feet;
  }

  private adopt(foot: Foot, home: Vector3, shown: Vector3): void {
    foot.spot.copy(shown);
    foot.home.copy(home);
    foot.pace.set(0, 0, 0);
    foot.past.set(0, 0, 0);
    foot.through = 1;
    foot.rest = 0;
  }

  /** On its way to where its place will be shortly after it lands. */
  private swing(foot: Foot, dt: number, landed: () => void): void {
    foot.through = Math.min(1, foot.through + dt / foot.takes);
    GOAL.copy(foot.home).addScaledVector(foot.pace, foot.takes * (1 + STEP.beyond - foot.through)).add(foot.past);
    const t = foot.through;
    foot.spot.copy(foot.from).lerp(GOAL, t * t * (3 - 2 * t));
    if (t < 1) return;
    if (foot.past.lengthSq() > 0) foot.rest = STEP.rests;
    foot.past.set(0, 0, 0);
    landed();
  }

  /** Sends the foot that is the way he is thrown out after him, once the other is down. */
  private stumble(): void {
    const [left, right] = this.feet;
    const [foot, other] = OFF.copy(left.home).sub(right.home).dot(this.thrown) > 0 ? [left, right] : [right, left];
    if (other.through < STEP.overlap) return;
    if (foot.through >= 1) {
      foot.from.copy(foot.spot);
      foot.through = 0;
    }
    foot.takes = STEP.catching;
    foot.past.copy(this.thrown);
    this.thrown.set(0, 0, 0);
  }

  /** Picks up the foot that has been left the furthest behind, if it has been left far enough. */
  private lift(speed: number): void {
    const [left, right] = this.feet;
    const slack = speed < STEP.still ? STEP.slack : STEP.moving;
    const behind = (foot: Foot): number => {
      OFF.copy(foot.home).sub(foot.spot).setY(0);
      const way = foot.pace.length();
      // A foot his travel is leaving behind goes before one it is running up to.
      if (way <= STEP.still) return OFF.length();
      return OFF.length() + Math.max(0, OFF.dot(foot.pace) / way) + (STEP.leads * foot.home.dot(foot.pace)) / way;
    };
    const [first, second] = behind(left) > behind(right) ? [left, right] : [right, left];
    for (const foot of [first, second]) {
      const other = foot === left ? right : left;
      const away = OFF.copy(foot.home).sub(foot.spot).setY(0).length();
      const down = speed > STEP.brisk ? STEP.overlap : 1;
      if (foot.through < 1 || away <= slack || ((other.through < down || foot.rest > 0) && away < STEP.torn)) continue;
      foot.from.copy(foot.spot);
      foot.through = 0;
      foot.takes = Math.min(STEP.longest, Math.max(STEP.shortest, STEP.stride / Math.max(speed, 1e-3)));
      return;
    }
  }
}

function rate(perSecond: number, dt: number): number {
  return 1 - Math.exp(-perSecond * dt);
}
