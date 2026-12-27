// What is seen at the main gate while the sentry reads the pass: he steps into Arman's way with his hand out, Arman
// holds the paper up to him, and the view comes round so that both are in it. portering.ts says when.
import { MathUtils, Vector3 } from 'three';
import { distanceXZ, type P2 } from '../ai/geometry';
import type { Guard } from '../ai/guards';
import type { Barred } from '../ai/porters';
import type { CollisionWorld } from '../core/collision';
import type { Player } from '../core/types';
import { GATE } from '../world/fortLayout';
import { FORT_PLAN } from '../world/fortPlan';
import { type Beat, type GateTalk, LET_GO, STOPS_AT } from './porterRules';

const [POST_X, POST_Z] = FORT_PLAN.patrols.find((p) => p.sentry !== undefined)!.points[0];
const POST: P2 = { x: POST_X, z: POST_Z };
/** He sees a man with a load coming from this far before where he stops him, and no further to the side, m. */
const NOTICES = 7;
const ASIDE = 5;
/** Into his way: this far ahead of where the man is, no nearer the middle of the jambs than this, m. */
const AHEAD = 1.25;
const OPENING = GATE.half - 0.7;
/** He waits this much of the way from the man's line toward his own post. */
const TOWARD_POST = 0.15;
/** How long he takes to step back out of it, s. */
const STEPS_BACK = 1.2;
/**
 * The view looks at the middle of the two from this far off and at these heights over the ground, m. It stands beside
 * them on his free side if it can, `round` rad toward Arman's front (− toward his back), so that both faces show.
 */
const VIEW = { distance: 1.55, eye: 1.45, at: 1.34, rounds: [0.25, 0.6, -0.2, 0.95], nearer: [1, 0.8] } as const;
/** The lens keeps this far short of a wall, m. */
const ROOM = 0.35;
/** Porters walk out no nearer to him than this, and queue this far behind him, m. */
const CLEAR = 4.5;
const QUEUE = 2.5;

export class GateMoment {
  private on = false;
  /** He is watching a man with a load walk up. */
  private watching = false;
  /** Seconds left of his stepping back. */
  private back = 0;
  private readonly stand = { x: POST_X, z: POST_Z };
  private readonly eyes = new Vector3();
  private readonly theirs = new Vector3();
  private readonly hand = new Vector3();
  private readonly pass = new Vector3();
  private readonly paper = new Vector3();
  private readonly toward = new Vector3();

  constructor(private readonly player: Player, private readonly sentry: Guard, private readonly collision: CollisionWorld) {}

  /** The talk is on and the view is on the two: nothing else is to be pointed at meanwhile. */
  get staged(): boolean { return this.on; }

  /** How porters keep off while he walks up and while it lasts, so that nobody crosses the picture; null otherwise. */
  get keepClear(): Barred | null {
    return this.on || this.watching ? this.near : null;
  }

  /** No porter steps up past him to the sentry, from either side, nor walks out at him. */
  private readonly near = (from: P2, to: P2): boolean => {
    const me = this.player.position;
    const mine = distanceXZ(me, this.stand);
    const [was, will] = [distanceXZ(from, this.stand), distanceXZ(to, this.stand)];
    if (will < was) return was > mine + 0.5 && will < mine + QUEUE;
    return distanceXZ(to, me) < CLEAR && distanceXZ(to, me) < distanceXZ(from, me);
  };

  /** One frame by the gate; `loaded`: Arman has a sack up. */
  update(dt: number, talk: GateTalk, loaded: boolean): void {
    const { beat } = talk;
    if (beat) {
      if (!this.on) this.begin();
      this.show(beat);
      return;
    }
    if (this.on) this.end(talk.passed);
    this.back -= dt;
    this.attend(talk, loaded);
  }

  reset(): void {
    if (this.on) this.end(false);
    this.watching = false;
    this.back = 0;
    this.sentry.address(null);
  }

  /** Where he stands to stop a man who is `x` out from the gate. */
  private meet(x: number): void {
    const { z } = this.player.position;
    this.stand.x = x - AHEAD;
    this.stand.z = MathUtils.clamp(z + (POST.z - z) * TOWARD_POST, -OPENING, OPENING);
  }

  /** Outside the talk: stepping back, telling a man to keep back, or walking into the way of one who comes. */
  private attend(talk: GateTalk, loaded: boolean): void {
    const face = this.player.position;
    const out = face.x - STOPS_AT;
    this.watching = loaded && !talk.passed && out > -AHEAD && out < NOTICES && Math.abs(face.z) < ASIDE;
    if (this.watching) this.meet(STOPS_AT);
    if (this.back <= 0 && !this.watching && !talk.waiting && talk.line === null) {
      this.sentry.address(null);
      return;
    }
    this.eyes.copy(face).y += 1.55;
    this.sentry.address({
      face, eyes: this.eyes, stand: this.back > 0 ? POST : this.watching ? this.stand : undefined, hand: talk.waiting ? this.halt() : null,
    });
  }

  private begin(): void {
    this.on = true;
    this.back = 0;
    const me = this.player.position;
    this.meet(me.x);
    const toward = this.toward.set(this.stand.x - me.x, 0, this.stand.z - me.z).normalize();
    // His free side, where no sack is between the lens and his face.
    const side = new Vector3(toward.z, 0, -toward.x);
    const eye = this.clearView(toward, side);
    if (eye && (eye.x - me.x) * side.x + (eye.z - me.z) * side.z < 0) side.negate();
    this.paper.copy(side).addScaledVector(toward, 0.6).setY(0.35).normalize();
    if (eye) this.player.glance(LET_GO + 0.2, undefined, { eye, at: this.middle() });
  }

  /** Halfway between the man and where the sentry stands to stop him. */
  private middle(): Vector3 {
    const me = this.player.position;
    return new Vector3((me.x + this.stand.x) / 2, me.y + VIEW.at, (me.z + this.stand.z) / 2);
  }

  /** A place for the lens from which nothing solid hides the two, or null: then the view stays where it is. */
  private clearView(toward: Vector3, side: Vector3): Vector3 | null {
    const me = this.player.position;
    const middle = this.middle();
    const faces = [new Vector3(me.x, me.y + 1.55, me.z), new Vector3(this.stand.x, me.y + 1.6, this.stand.z)];
    for (const near of VIEW.nearer) {
      for (const free of [1, -1]) {
        for (const round of VIEW.rounds) {
          const out = side.clone().multiplyScalar(free * Math.cos(round)).addScaledVector(toward, Math.sin(round));
          const eye = middle.clone().addScaledVector(out, VIEW.distance * near).setY(me.y + VIEW.eye);
          const beyond = eye.clone().addScaledVector(out, ROOM);
          if (this.collision.lineOfSight(middle, beyond) && faces.every((face) => this.collision.lineOfSight(eye, face))) return eye;
        }
      }
    }
    return null;
  }

  private show({ halt, offer, eyes }: Beat): void {
    const me = this.player.position;
    const toward = this.toward.set(this.sentry.position.x - me.x, 0, this.sentry.position.z - me.z).normalize();
    this.pass.copy(me).addScaledVector(toward, 0.5).y += 1.22;
    this.player.character.holdOut(offer ? this.pass : null, this.paper);
    this.theirs.copy(this.sentry.position).y += 1.62;
    this.player.attending = this.theirs;
    this.eyes.copy(me).y += 1.52;
    const hand = halt ? this.halt() : null;
    this.sentry.address({ face: me, stand: this.stand, eyes: eyes === 'pass' ? this.pass : this.eyes, hand });
  }

  /** Where the sentry's free hand is when it says stop. */
  private halt(): Vector3 {
    const { position } = this.sentry;
    const me = this.player.position;
    const away = Math.hypot(me.x - position.x, me.z - position.z) || 1;
    const [x, z] = [(me.x - position.x) / away, (me.z - position.z) / away];
    return this.hand.set(position.x + x * 0.5 + z * 0.14, position.y + 1.34, position.z + z * 0.5 - x * 0.14);
  }

  private end(passed: boolean): void {
    this.on = false;
    this.player.attending = null;
    this.player.character.holdOut(null);
    // Let go, he steps back and the view's own time runs out; broken off, the view comes back at once.
    if (passed) this.back = STEPS_BACK;
    else this.player.glance(0);
  }
}
