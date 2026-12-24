// A sole under a climbing clip: it stands where the wall puts what the clip has, and stays there, to the millimetre, for
// as long as the move keeps it on.
import { Vector3 } from 'three';
import type { Wall } from '../core/types';

/** A foot taken over by a climbing clip steps across to the clip's place in this long, s, this far off the stone. */
export const SETTLE = { time: 0.25, lift: 0.07 } as const;

export class Planted {
  private readonly spot = new Vector3();
  private readonly from = new Vector3();
  private readonly stepping = new Vector3();
  private share = 0;
  private settled = 1;

  /** The climb takes the foot over, from the point `from`. */
  take(from: Vector3): void {
    this.from.copy(from);
    this.share = 0;
    this.settled = 0;
  }

  /** The foot's hold this frame, for a clip that has its ankle at `ankle` and a move that has it `share` on. */
  hold(wall: Wall, ankle: Vector3, share: number, dt: number): Vector3 {
    // In flight or coming down it goes where the clip takes it; once down, and while it leaves, the hold stays put. A
    // move that takes over while the foot is all but down has it down: the spot stays.
    if (this.settled < 1 || (share < 1 && share >= this.share)) wall.foothold(ankle, this.spot);
    this.share = share;
    if (this.settled >= 1) return this.spot;
    this.settled = Math.min(1, this.settled + dt / SETTLE.time);
    const eased = this.settled * this.settled * (3 - 2 * this.settled);
    return this.stepping.lerpVectors(this.from, this.spot, eased)
      .addScaledVector(wall.normal, SETTLE.lift * Math.sin(Math.PI * this.settled));
  }
}
