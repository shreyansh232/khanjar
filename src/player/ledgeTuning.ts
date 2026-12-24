// How far the climber's hands reach and how long his moves take.
import { CLIMBER } from '../world/ledgeRows';

export const LEDGE = {
  /** A standing body reaches this high with its hands. */
  standingReach: 2.15,
  handSpacing: CLIMBER.handSpacing,
  /** One shimmy step along the ledge, m, and the speed of it, m/s. */
  shimmyStep: 0.5,
  shimmySpeed: 1.2,
  reachTime: 0.55,
  /**
   * A captured reach up one hold, climbing and free-running. With the way up held, the next takes over before the last
   * step (reachUp.ts), so a course takes about 0.85 s, or 0.6 s.
   */
  reachUpTime: 1.05,
  quickReachUpTime: 0.75,
  /** Coming to rest after a reach his weight sinks this far, m, and comes back, over this long, s. */
  settle: { sag: 0.035, time: 0.5 },
  /** Free-running (run + jump held) climbs this much faster. */
  fastFactor: 0.62,
  mountTime: 0.95,
  mantleTime: 0.95,
  /** Lowering himself over a roof's edge; he has turned to face the wall this far into it. */
  lowerTime: 1.2,
  lowerTurn: 0.36,
  catchTime: 0.5,
  /** The next move starts once the current one is this far along (continuous climbing). */
  chainAt: 0.55,
  /** A leap along a row covers up to this far, m, taking leapTime. */
  leapRange: 4,
  /** How far he swings out from the wall in a leap, clear of a balcony, m. */
  leapSwing: 0.9,
  leapTime: 0.6,
  wrapTime: 0.75,
} as const;
