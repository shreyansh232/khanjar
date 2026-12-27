// A dead man taken by the shoulders and dragged, walking backwards and slowly, to where nobody will come on him. E
// takes him up and puts him down; put into straw he is gone for good.
import { Vector3 } from 'three';
import type { Guard } from '../ai/guards';
import type { ActionStep, GameContext, LimbTargets, Player, PlayerAction } from '../core/types';
import { inputDirection } from '../player/locomotion';
import { HAY_TO_HIDE_IN } from '../world/fortYard';
import type { Interaction } from './interactions';

/** How fast a man goes backwards with another in his hands, m/s. */
const PACE = 0.75;
/** Getting to his head and taking hold takes this long at least, s, the last of it stooping; from further off he walks, m/s. */
const TAKE_SECONDS = 0.5;
const STOOP = 0.35;
const GO_PACE = 2.5;
/** A struck man falls on away from the blade: he is still to hand from here, m. */
const BODY_REACH = 2.4;
/** The hands are this far before him and this high off the ground, m. */
const REACH = 0.42;
const LIFTED = 0.45;
/** Half the width between the hands. */
const GRIP = 0.17;
/** Held this near a heap's edge, the body goes in, m. */
const BY_THE_STRAW = 1;
const ACT = ['KeyE', 'Mouse0'] as const;
const HELD = ['Mouse2', 'Space', 'KeyC', 'KeyF', 'KeyG', 'KeyQ', 'KeyT', 'KeyV'] as const;

export class Carrying {
  readonly interactions: readonly Interaction[];
  private body: Guard | null = null;
  /** Those already under the straw. */
  private readonly stowed = new Set<Guard>();
  private down = false;
  /** Frames the action has run, and the count last seen: a move that takes its place stops them. */
  private ran = 0;
  private seen = 0;
  private readonly hands = new Vector3();

  constructor(
    private readonly ctx: GameContext, private readonly player: Player, private readonly guards: readonly Guard[], free: () => boolean,
    /** Told of a body nobody will find. */
    private readonly gone: (at: Vector3) => void,
  ) {
    this.interactions = guards.map((guard, i): Interaction => ({
      id: `body-${i}`, at: () => guard.limp?.hips ?? guard.position, label: 'Take up the body', reach: BODY_REACH, discoverAt: -1,
      // The havildar's key comes first: both lie within reach, and his hips may be the nearer.
      available: () => guard.limp !== null && !guard.hasKey && !this.stowed.has(guard) && free(),
      perform: () => this.take(guard),
    }));
  }

  get busy(): boolean { return this.body !== null; }
  get prompt(): string | null {
    if (!this.body) return null;
    return this.byStraw() ? 'Put him in the hay' : 'Put him down';
  }

  /** A dead man to hand who is not under the straw yet. */
  lies(from: Vector3): boolean {
    return this.guards.some((g) => {
      const hips = g.limp?.hips;
      return !!hips && !this.stowed.has(g) && Math.abs(hips.y - from.y) < 1 && Math.hypot(hips.x - from.x, hips.z - from.z) <= BODY_REACH;
    });
  }

  reset(): void {
    this.drop();
    for (const guard of this.stowed) guard.station(true);
    this.stowed.clear();
  }

  private drop(): void {
    this.body?.limp?.hold(null);
    this.body = null;
  }

  update(inFight: boolean): void {
    if (!this.body) return;
    const interrupted = this.ran === this.seen;
    this.seen = this.ran;
    if (interrupted || this.player.mode !== 'action') return this.drop();
    const { input } = this.ctx;
    for (const code of HELD) input.consume(code);
    const act = ACT.some((code) => input.wasPressed(code));
    for (const code of ACT) input.consume(code);
    if (act || inFight) this.letGo(act && this.byStraw());
  }

  private letGo(intoStraw: boolean): void {
    const body = this.body!;
    this.down = true;
    if (intoStraw) {
      // Out of the world altogether: whoever only hides him is shown again by the fight's camera (combat/director.ts).
      body.station(false);
      this.stowed.add(body);
      this.gone(body.position);
    }
    this.drop();
  }

  private byStraw(): boolean {
    return HAY_TO_HIDE_IN.some(([x, z, w, d]) => Math.hypot(this.hands.x - x, this.hands.z - z) <= Math.max(w, d) / 2 + BY_THE_STRAW);
  }

  private take(guard: Guard): void {
    this.body = guard;
    this.down = false;
    this.seen = -1;
    if (!this.player.perform(this.dragging(guard))) this.body = null;
  }

  private dragging(guard: Guard): PlayerAction {
    const limp = guard.limp!;
    const head = new Vector3().subVectors(limp.shoulders, limp.hips).setY(0).normalize();
    // Beyond his head, looking down the length of him.
    const spot = limp.shoulders.clone().addScaledVector(head, REACH);
    const first = Math.atan2(-head.x, -head.z);
    const limbs: LimbTargets = { handL: new Vector3(), handR: new Vector3(), pelvis: new Vector3(), chest: new Vector3() };
    const drive = { x: 0, z: 0 };
    const step: ActionStep = { position: null, drive, face: first, anim: 'kneel', done: false };
    const taking = Math.max(TAKE_SECONDS, Math.hypot(spot.x - this.player.position.x, spot.z - this.player.position.z) / GO_PACE);
    let t = 0;
    let held = false;
    return {
      update: (dt) => {
        this.ran++;
        t += dt;
        const at = this.player.position;
        if (t < taking) {
          const left = Math.max(dt, taking - t);
          drive.x = (spot.x - at.x) / left;
          drive.z = (spot.z - at.z) / left;
          const going = left > STOOP && taking > TAKE_SECONDS;
          step.face = going ? Math.atan2(drive.x, drive.z) : first;
          step.anim = going ? 'walk' : 'kneel';
        } else {
          if (!held) limp.hold(this.hands);
          held = true;
          this.walk(step, drive);
          step.limbs = this.bend(limbs);
          guard.position.set(limp.hips.x, guard.position.y, limp.hips.z);
        }
        step.done = this.down || this.body !== guard;
        return step;
      },
    };
  }

  /** Back the way the keys ask, his face to the man he has. */
  private walk(step: ActionStep, drive: { x: number; z: number }): void {
    const { forward, strafe } = this.ctx.input.moveAxes();
    const moving = forward !== 0 || strafe !== 0;
    const way = moving ? inputDirection(this.player.controlYaw, forward, strafe) : { x: 0, z: 0 };
    drive.x = way.x * PACE;
    drive.z = way.z * PACE;
    if (moving) step.face = Math.atan2(-way.x, -way.z);
    step.anim = moving ? 'walk' : 'idle';
  }

  /** Stooped, both hands under his shoulders. */
  private bend(limbs: LimbTargets): LimbTargets {
    const { position: p, yaw } = this.player;
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
    this.hands.set(p.x + fx * REACH, p.y + LIFTED, p.z + fz * REACH);
    limbs.handL!.set(this.hands.x + fz * GRIP, this.hands.y, this.hands.z - fx * GRIP);
    limbs.handR!.set(this.hands.x - fz * GRIP, this.hands.y, this.hands.z + fx * GRIP);
    limbs.pelvis!.set(p.x - fx * 0.1, p.y + 0.76, p.z - fz * 0.1);
    limbs.chest!.set(p.x + fx * 0.34, p.y + 1.08, p.z + fz * 0.34);
    return limbs;
  }
}
