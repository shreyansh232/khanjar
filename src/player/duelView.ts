// The view of a duel. From straight behind, a man hides the one he fights; so with a single guard before him the lens
// drifts aside until both are seen. Only the picture moves: the keys keep their direction in the world while one is
// held, and the mouse has the view back the moment it moves.
import { CAMERA } from './cameraTuning';
import { smoothing, turnToward, wrapAngle } from './locomotion';

export const DUEL_VIEW = {
  /** The guard is kept at least this far off the middle of the view and at most that far, rad. */
  beside: 0.55,
  most: 0.8,
  /** The lens goes there no faster than this, rad/s; the farther a guard goes out of the picture, the more it hurries, up to `hurry` at `lost`. */
  speed: 0.65,
  hurry: 1.5,
  lost: 1.5,
  /** How quickly the drift gets going, and comes to rest, 1/s. */
  starts: 8,
  rests: 3,
  /** The mouse has been still this long, s, before the lens moves of its own accord. */
  idle: 2,
  /** A guard farther away than this is no duel yet, m. */
  range: 7,
  /** The keys never point further than this from the way the picture looks, rad: past it they go by the guard. */
  keysOff: 0.8,
  /** A guard already this far to one side stays on that side, rad: the lens never travels back behind the man. */
  chosen: 0.2,
  /** Share of the arm that must be free on a side to go there, and to stay. */
  room: 0.9,
  stay: 0.65,
  /** With no room on either side the lens looks over him from this much higher, rad, and rises this quickly, 1/s. */
  raise: 0.2,
  rises: 1.5,
  /** While the mouse moves with a key held, this share of its turn goes into bringing keys and picture together. */
  slips: 0.5,
} as const;

/** What the duel view goes by this frame. Angles are world yaws. */
export interface DuelFrame {
  /** Direction to the one man he fights; null outside a duel. */
  toward: number | null;
  /** Seconds since the mouse last moved, and how far it turned the view this frame, rad. */
  sinceLook: number;
  turned: number;
  /** A movement key is held: the way it points must not change. */
  steering: boolean;
  /** Share of the arm that would be free with the view looking along `yaw` and the guard on `side` of the picture. */
  room: (yaw: number, side: number) => number;
}

export class DuelView {
  /** How far the picture looks from the way the keys go, rad, and how much higher the lens stands. */
  off = 0;
  raised = 0;
  /** The side the guard is kept on: +1 left in the picture, -1 right, 0 behind him. Only the two men's own steps change it. */
  private side: -1 | 0 | 1 | null = null;
  private speed = 0;

  /** The shoulder the lens looks over: the one away from the guard, so that the two men stand apart in the picture. */
  get over(): 1 | -1 {
    return this.side === 1 ? -1 : 1;
  }

  reset(): void {
    this.off = this.raised = this.speed = 0;
    this.side = null;
  }

  /** Moves the view on; returns the yaw of the keys. */
  update(dt: number, yaw: number, frame: DuelFrame): number {
    if (frame.toward === null || frame.sinceLook < DUEL_VIEW.idle) return this.yields(dt, yaw, frame);
    const view = yaw + this.off;
    const away = wrapAngle(frame.toward - view);
    this.side ??= this.sideWithRoom(frame.toward, away, frame.room);
    if (this.side * away < -DUEL_VIEW.chosen) this.side = this.side === 1 ? -1 : 1;
    const leaving = Math.min(1, Math.max(0, (Math.abs(away) - DUEL_VIEW.most) / (DUEL_VIEW.lost - DUEL_VIEW.most)));
    this.drift(dt, this.wayTo(away, frame), DUEL_VIEW.speed + (DUEL_VIEW.hurry - DUEL_VIEW.speed) * leaving);
    this.lift(dt, this.side === 0 ? DUEL_VIEW.raise : 0);
    return this.keys(dt, yaw, frame);
  }

  /** No duel, or the mouse has the view: the picture stays as it is and the keys come back to it. */
  private yields(dt: number, yaw: number, { toward, sinceLook, turned, steering }: DuelFrame): number {
    this.side = null;
    if (toward === null) this.lift(dt, 0);
    if (!steering) return this.together(yaw);
    if (sinceLook >= DUEL_VIEW.idle) this.drift(dt, -this.off);
    else {
      this.speed = 0;
      this.off -= Math.sign(this.off) * Math.min(Math.abs(this.off), Math.abs(turned) * DUEL_VIEW.slips);
    }
    return yaw;
  }

  /** The mouse has moved: what the lens rose by belongs to its pitch from now on. */
  handOver(): number {
    const { raised } = this;
    this.raised = 0;
    return raised;
  }

  /** The keys go by the picture again. With none held nobody can tell. */
  private together(yaw: number): number {
    const view = yaw + this.off;
    this.off = this.speed = 0;
    return view;
  }

  /** How far the picture has to turn for a guard `away` rad off its middle to stand well in it, beside him. */
  private wayTo(away: number, { toward, room }: DuelFrame): number {
    if (Math.abs(away) > DUEL_VIEW.most) return away - Math.sign(away) * DUEL_VIEW.most;
    const short = DUEL_VIEW.beside - Math.abs(away);
    if (!this.side || short < 0 || room(toward! - this.side * DUEL_VIEW.beside, this.side) < DUEL_VIEW.stay) return 0;
    return (this.side * away - DUEL_VIEW.beside) * this.side;
  }

  /** Moves the picture `wanted` rad round, gently off and gently to rest. */
  private drift(dt: number, wanted: number, fastest: number = DUEL_VIEW.speed): void {
    const goal = Math.max(-fastest, Math.min(fastest, wanted * DUEL_VIEW.rests));
    this.speed += (goal - this.speed) * smoothing(DUEL_VIEW.starts, dt);
    this.off += this.speed * dt;
  }

  private lift(dt: number, goal: number): void {
    this.raised += (goal - this.raised) * smoothing(DUEL_VIEW.rises, dt);
  }

  /** Where the keys point: at the guard when none is held; held ones stay, unless the picture has left them behind. */
  private keys(dt: number, yaw: number, { toward, steering }: DuelFrame): number {
    const view = yaw + this.off;
    const off = steering ? this.off : wrapAngle(view - toward!);
    const allowed = Math.max(-DUEL_VIEW.keysOff, Math.min(DUEL_VIEW.keysOff, off));
    const next = steering ? turnToward(yaw, view - allowed, CAMERA.fightTurn * dt) : view - allowed;
    this.off = view - next;
    return next;
  }

  /** The side the guard is on already, else that of his sword arm, if the lens has room there; 0 when it has none. */
  private sideWithRoom(toward: number, away: number, room: DuelFrame['room']): -1 | 0 | 1 {
    const first = away < -DUEL_VIEW.chosen ? -1 : 1;
    for (const side of [first, -first] as const) {
      if (room(toward - side * DUEL_VIEW.beside, side) > DUEL_VIEW.room) return side as -1 | 1;
    }
    return 0;
  }
}
