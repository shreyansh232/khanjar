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
import { haltHand, NEAR, twoShot } from './twoShot';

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
  private readonly face = new Vector3();
  /** The view has come in to the faces. */
  private close = false;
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
      face, eyes: this.eyes, stand: this.back > 0 ? POST : this.watching ? this.stand : undefined,
      hand: talk.waiting ? haltHand(this.sentry.position, face, this.hand) : null,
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
    const shot = twoShot(this.collision, me, this.stand);
    if (shot && (shot.eye.x - me.x) * side.x + (shot.eye.z - me.z) * side.z < 0) side.negate();
    // The seal is for the sentry; it is turned only so far to the lens as to be seen.
    this.paper.copy(toward).multiplyScalar(0.76).addScaledVector(side, 0.65).setY(0.2).normalize();
    this.close = false;
    if (shot) this.player.glance(LET_GO + 0.6, undefined, shot);
  }

  private show({ halt, offer, up, near }: Beat): void {
    const me = this.player.position;
    const toward = this.toward.set(this.sentry.position.x - me.x, 0, this.sentry.position.z - me.z).normalize();
    // The wrist: held out to the man at the height of the breast, the elbow bent, the sheet below both faces and between them.
    this.pass.copy(me).addScaledVector(toward, 0.4);
    this.pass.x += toward.z * 0.1;
    this.pass.z -= toward.x * 0.1;
    this.pass.y += 1.15;
    this.player.character.holdOut(offer ? this.pass : null, this.paper);
    this.theirs.copy(this.sentry.position).y += 1.62;
    this.player.attending = this.theirs;
    // His eyes go from the face down to the sheet, and at the end slowly up again.
    this.eyes.copy(this.pass).y -= 0.08;
    this.eyes.lerp(this.face.copy(me).setY(me.y + 1.52), up);
    const hand = halt ? haltHand(this.sentry.position, me, this.hand) : null;
    this.sentry.address({ face: me, stand: this.stand, eyes: this.eyes, hand });
    if (near && !this.close) {
      this.close = true;
      const shot = twoShot(this.collision, me, this.sentry.position, NEAR);
      if (shot) this.player.reframe(shot);
    }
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
