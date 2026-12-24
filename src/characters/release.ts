// A hand or sole keeps its hold only as long as the limb is long. Carried past that by the climb (a course higher than
// the clip is made for), it comes away and follows the clip, rather than slide after the hold or stretch to it.

/** A hold further from the shoulder or hip than this share of the limb's length is out of its reach. */
const STRAIGHT = 0.997;
/** A limb comes away from its hold over this long, s, and takes it again as quickly. */
const LEAVING = 0.1;

export class Release {
  private kept = 1;

  /**
   * How much of the move's `share` a limb keeps on a hold `away` from where it hangs, being `length` long. A limb the
   * move has taken off (share 0) starts afresh.
   */
  of(share: number, away: number, length: number, dt: number): number {
    if (share <= 0) this.kept = 1;
    else {
      const step = dt / LEAVING;
      this.kept = away > length * STRAIGHT ? Math.max(0, this.kept - step) : Math.min(1, this.kept + step);
    }
    return share * this.kept * this.kept * (3 - 2 * this.kept);
  }
}
