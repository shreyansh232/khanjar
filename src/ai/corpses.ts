// Bodies left lying are found: calm guards look about for them, a few checks a second between the lot of
// them. The finder walks over, looks, and raises the alarm; each body is reported once. A killing someone saw
// is known only as long as a witness lives, unless one of them has told others.
import type { Vector3 } from 'three';
import { DETECTION } from './detection';
import { distanceXZ, headingTo, type P2, wrapAngle } from './geometry';

/** A body this far off can be made out, m. */
const SIGHT_RANGE = 12;
/** This close he all but trips over it, whichever way he faces, m. */
const UNDERFOOT = 2.5;
const SAME_GROUND = 3;
/** Seconds between one guard's look and the next guard's. */
const CHECK_EVERY = 0.2;
/** Height on the body that has to be in view. */
const BODY_HEIGHT = 0.5;
/** The finder is over the body this close, m, and stares this long before he shouts. */
const ARRIVED = 2;
const LOOK_SECONDS = 1.2;
/** If he cannot get there (it lies out of reach), he shouts from where he is after this long, s. */
export const REPORT_WITHIN_SECONDS = 8;

export interface Watchman {
  readonly position: Vector3;
  readonly facing: number;
  readonly alive: boolean;
  /** Alive, calm, and so able to notice and go to see. */
  readonly idle: boolean;
  canSee(point: Vector3, height: number): boolean;
  /** Walks over to the body and looks at it. */
  investigate(body: Vector3): void;
}

interface Finding<W> {
  body: Vector3;
  finder: W;
  seconds: number;
  looked: number;
}

/** Whether a guard at `eye`, facing `facing`, can make out a body at `body` (walls aside). */
export function noticesBody(eye: P2 & { y: number }, facing: number, body: P2 & { y: number }): boolean {
  const distance = distanceXZ(eye, body);
  if (distance > SIGHT_RANGE || Math.abs(eye.y - body.y) > SAME_GROUND) return false;
  if (distance <= UNDERFOOT) return true;
  return Math.abs(wrapAngle(headingTo(eye, body) - facing)) <= (DETECTION.fovDegrees * Math.PI) / 360;
}

export class Corpses<W extends Watchman> {
  private unfound: Vector3[] = [];
  private findings: Finding<W>[] = [];
  private witnessed: { body: Vector3; witnesses: readonly W[] }[] = [];
  private sinceCheck = 0;
  private turn = 0;

  /** `raise` is told who found which body, once he has looked at it. */
  constructor(private readonly raise: (finder: W, body: Vector3) => void) {}

  /** A body now lies at `at` (the fallen one's live position); `witnesses` saw him fall. */
  add(at: Vector3, witnesses: readonly W[] = []): void {
    if (witnesses.length) this.witnessed.push({ body: at, witnesses });
    else this.unfound.push(at);
  }

  /** The body at `at` has been put where nobody will come on it. */
  remove(at: Vector3): void {
    this.unfound = this.unfound.filter((b) => b !== at);
    this.findings = this.findings.filter(({ body }) => body !== at);
    this.witnessed = this.witnessed.filter(({ body }) => body !== at);
  }

  /** `teller` has raised others: what he saw is common knowledge now. */
  told(teller: W): void {
    this.witnessed = this.witnessed.filter(({ witnesses }) => !witnesses.includes(teller));
  }

  reset(): void {
    this.unfound = [];
    this.findings = [];
    this.witnessed = [];
    this.sinceCheck = 0;
  }

  update(dt: number, watch: readonly W[]): void {
    this.forget();
    this.follow(dt);
    this.look(dt, watch);
  }

  /** The last witness to fall takes what he saw with him: the body is there to be found again. */
  private forget(): void {
    this.witnessed = this.witnessed.filter(({ body, witnesses }) => {
      if (witnesses.some((w) => w.alive)) return true;
      this.unfound.push(body);
      return false;
    });
  }

  /** Finders on their way over; one who is cut down or finds worse trouble leaves the body unfound. */
  private follow(dt: number): void {
    this.findings = this.findings.filter((finding) => {
      const { finder, body } = finding;
      if (!finder.idle) {
        this.unfound.push(body);
        return false;
      }
      finding.seconds += dt;
      if (distanceXZ(finder.position, body) <= ARRIVED) finding.looked += dt;
      if (finding.looked < LOOK_SECONDS && finding.seconds < REPORT_WITHIN_SECONDS) return true;
      this.raise(finder, body);
      return false;
    });
  }

  /** Lets the next calm guard near a body look for it. */
  private look(dt: number, watch: readonly W[]): void {
    this.sinceCheck += dt;
    if (!this.unfound.length || this.sinceCheck < CHECK_EVERY) return;
    this.sinceCheck = 0;
    const near = watch.filter((g) => g.idle && !this.findings.some((f) => f.finder === g)
      && this.unfound.some((b) => g.position.distanceTo(b) <= SIGHT_RANGE));
    if (!near.length) return;
    const finder = near[this.turn++ % near.length];
    const body = this.unfound.find((b) => noticesBody(finder.position, finder.facing, b) && finder.canSee(b, BODY_HEIGHT));
    if (!body) return;
    this.unfound.splice(this.unfound.indexOf(body), 1);
    this.findings.push({ body, finder, seconds: 0, looked: 0 });
    finder.investigate(body);
  }
}
