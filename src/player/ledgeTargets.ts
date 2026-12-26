// Which points the IK gets for a climbing frame, and who has the soles: the climbing clips leave them to the wall
// (foothold.ts), the poses made by hand step them up it (climbPose.ts). Each goes on from where the other left them.
import { Vector3 } from 'three';
import type { LimbTargets, Wall } from '../core/types';
import { type LedgeFace, uOf } from '../world/ledges';
import { FootPlant, footHold, type Soles, torsoTargets } from './climbPose';
import { wallOf } from './foothold';
import type { Frame } from './ledgeMoves';

const UP = new Vector3(0, 1, 0);

export class LedgeTargets {
  private plant: FootPlant;
  readonly wall: Wall;
  /** The last frame's pose was a clip's: the wall has his soles, not `plant`. */
  private wallHasSoles = false;

  /** `from`: where his soles are now, when they step to their holds from there. */
  constructor(private readonly face: LedgeFace, feet: Vector3, u: number, from?: Soles) {
    this.plant = new FootPlant(face, feet, u, from);
    this.wall = wallOf(face);
  }

  get soles(): Soles {
    const { L, R } = this.wall.soles;
    return this.wallHasSoles ? { L: L.clone(), R: R.clone() } : this.plant.soles;
  }

  /** His feet are somewhere new altogether: after a leap. */
  replant(feet: Vector3, u: number): void {
    this.plant = new FootPlant(this.face, feet, u);
  }

  /** `turning`: how far he is still turned away from this wall, radians. `goal`: where the move under way takes him. */
  of(frame: Frame, turning: number, dt: number, goal: Vector3): LimbTargets | null {
    const { feet, wrists, pin, share, soles: placed } = frame;
    this.handOverSoles(pin === 'clip' || pin === 'over');
    const played = { handL: wrists.L, handR: wrists.R, footL: placed?.L, footR: placed?.R, share };
    if (pin === 'clip') {
      // Soles the move places itself; the next one sets out from them.
      if (placed?.L) this.wall.soles.L.copy(placed.L);
      if (placed?.R) this.wall.soles.R.copy(placed.R);
      return { ...played, wall: this.wall };
    }
    // Over the top there is no wall to keep his knees out of: the clip and its shares are all.
    if (pin === 'over') return { ...played, firm: true, posed: true };
    if (pin === 'none') return placed ? { footL: placed.L, footR: placed.R, share } : null;
    const u = uOf(this.face, feet);
    const hands = { handL: wrists.L, handR: wrists.R };
    const torso = torsoTargets(this.face, feet, u, frame.bend);
    for (const point of [torso.pelvis, torso.chest]) point.sub(feet).applyAxisAngle(UP, turning).add(feet);
    if (pin === 'legs-follow') {
      return { ...hands, ...torso, footL: footHold(this.face, feet, u, -1), footR: footHold(this.face, feet, u, 1) };
    }
    const soles = this.plant.update(this.face, feet, u, dt, goal, placed);
    return { ...hands, ...torso, footL: soles.L, footR: soles.R, share };
  }

  private handOverSoles(toWall: boolean): void {
    if (toWall === this.wallHasSoles) return;
    this.wallHasSoles = toWall;
    const { L, R } = this.wall.soles;
    if (toWall) {
      const planted = this.plant.soles;
      L.copy(planted.L);
      R.copy(planted.R);
    } else {
      this.plant.stand(-1, L);
      this.plant.stand(1, R);
    }
  }
}
