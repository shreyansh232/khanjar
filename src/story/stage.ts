// Staged actors for cutscenes: people created for a scene (or Arman's own body, borrowed), placed,
// turned, walked along straight marks and animated on cue. Everything staged is removed when the scene ends.
import { Vector3, type Mesh, type Object3D } from 'three';
import { Armory, type Grip } from '../combat/armory';
import { SPEAR_SET_DOWN } from '../characters/template';
import type { AnimName, Character, GameContext } from '../core/types';
import { Performer } from './performer';
import type { ActorCue, Vec2 } from './types';

/** Living bodies a scene may borrow instead of creating someone, by the cue id that asks for them. */
export interface Borrowed { readonly arman: Character; readonly mark: Character }
/** At a cut everyone takes up his new pose in one short step, s: in no time at all nobody would move. */
const AT_THE_CUT = 1 / 120;
/** Someone who takes up a new pose behind a cut comes to rest in it, balance and head included, within this, s: the lens
 *  is placed for where he will be, not for where he was. */
const COMES_TO_REST = 1.5;
const STEP = 1 / 30;
/** Long enough for any one-shot clip to finish. */
const SETTLE_SECONDS = 10;

interface Actor {
  readonly character: Character;
  readonly performer: Performer;
  readonly armory: Armory;
  /** A guard's slung spear: hidden when the actor fights with a drawn talwar (a killer, not a watchman). */
  readonly spear: Object3D | undefined;
  readonly borrowed: boolean;
  /** What is in the hand; kept from shot to shot until a cue changes it. */
  grip: Grip;
  /** This shot's cue for the actor (null: stays as the last shot left it). */
  cue: ActorCue | null;
  /** How many of the cue's timed animations have started. */
  started: number;
  /** Where he looks, kept until a cue changes it. */
  look: ActorCue['look'];
  /** Lies on his back with his head raised, kept until a cue changes it. */
  headUp: boolean;
}

export class Stage {
  private readonly actors = new Map<string, Actor>();

  constructor(private readonly ctx: GameContext, private readonly borrowed: Borrowed) {}

  /** Everyone on the set, by cue id. */
  readonly cast = (): ReadonlyMap<string, Performer> => new Map([...this.actors].map(([id, a]) => [id, a.performer]));

  /** Whether this body plays a part in the scene. */
  has(body: Object3D): boolean {
    return [...this.actors.values()].some((actor) => actor.character.root === body);
  }

  /** Brings on this shot's cast; actors from earlier shots stay unless `clear` is set. */
  enter(cues: readonly ActorCue[], clear: boolean): void {
    if (clear) this.clear();
    for (const actor of this.actors.values()) actor.cue = null;
    for (const cue of cues) {
      const actor = this.actors.get(cue.id) ?? this.add(cue);
      actor.cue = cue;
      actor.started = 0;
      if (cue.grip) actor.grip = cue.grip;
      if (cue.look !== undefined) actor.look = cue.look;
      if (cue.headUp !== undefined) actor.headUp = cue.headUp;
      const root = actor.character.root;
      if (cue.at) root.position.set(cue.at[0], cue.y ?? 0, cue.at[1]);
      if (cue.facing !== undefined) root.rotation.y = cue.facing;
      if (cue.held) holdEndPose(actor.character, cue.held);
      this.startAnims(actor, cue, 0, 0);
      if (takesUpAPose(cue)) for (let t = 0; t < COMES_TO_REST; t += STEP) actor.character.update(STEP);
    }
    // The cut hides everyone taking up his pose; the operator then frames them as they will be seen.
    this.pose(AT_THE_CUT, 0);
    this.pose(AT_THE_CUT, 0);
  }

  /** Advances cues `local` seconds into the shot, then every actor's animation by `dt`. */
  update(dt: number, local: number): void {
    for (const actor of this.actors.values()) if (actor.cue) this.perform(actor, actor.cue, local);
    this.pose(dt, dt);
  }

  /** Animates everyone by `dt`, then turns heads (`ease` 0: at once) once every body is where it will be. */
  private pose(dt: number, ease: number): void {
    for (const actor of this.actors.values()) {
      actor.performer.release();
      actor.character.update(dt);
      actor.armory.show(actor.grip);
      if (actor.spear && actor.grip === 'talwar') actor.spear.visible = false;
    }
    const looks = [...this.actors.values()].map((actor) => [actor, this.lookPoint(actor.look)] as const);
    for (const [actor, point] of looks) actor.performer.lookAt(point, ease, actor.headUp);
  }

  private lookPoint(look: ActorCue['look']): Vector3 | null {
    if (!look) return null;
    if (typeof look !== 'string') return new Vector3(...look);
    return this.actors.get(look)?.performer.face().at ?? null;
  }

  /** Removes everyone created for the scene; a borrowed body is left for its owner to put back. */
  clear(): void {
    for (const actor of this.actors.values()) {
      actor.performer.release();
      actor.character.setLimbTargets(null);
      if (!actor.borrowed) this.ctx.scene.remove(actor.character.root);
    }
    this.actors.clear();
  }

  private add(cue: ActorCue): Actor {
    const living = cue.id === 'arman' || cue.id === 'mark' ? this.borrowed[cue.id] : null;
    if (!living && !cue.role) throw new Error(`staged actor ${cue.id} needs a role on its first cue`);
    const character = living ?? this.ctx.characters.create(cue.role!, cue.seed ?? 0);
    if (!living) this.ctx.scene.add(character.root);
    const actor: Actor = {
      character, performer: new Performer(character.root), armory: new Armory(character.root),
      spear: character.root.getObjectByName(SPEAR_SET_DOWN), borrowed: living !== null, grip: 'none', cue, started: 0, look: null, headUp: false,
    };
    // A skinned mesh is culled by the bounds of the pose it was first drawn in: a man lying down would lose his head
    // in a close-up of the floor.
    character.root.traverse((o) => { if ((o as Mesh).isMesh) o.frustumCulled = false; });
    this.actors.set(cue.id, actor);
    return actor;
  }

  private perform(actor: Actor, cue: ActorCue, local: number): void {
    this.startAnims(actor, cue, local, 0.25);
    if (cue.at && cue.walkTo) walk(actor.character, cue.at, cue.walkTo, cue, local);
  }

  private startAnims(actor: Actor, cue: ActorCue, local: number, fade: number): void {
    const anims = cue.anims ?? [];
    while (actor.started < anims.length && anims[actor.started].t <= local) {
      const { anim, once } = anims[actor.started];
      actor.character.play(anim, { once, fade });
      actor.started += 1;
    }
  }
}

/** He begins the shot in a stance he will keep, rather than in the middle of a move or a walk. */
function takesUpAPose({ anims = [], walkTo }: ActorCue): boolean {
  const first = anims.find((a) => a.t <= 0);
  return first !== undefined && !first.once && !walkTo;
}

/** Plays a one-shot animation through to its last frame at once. */
function holdEndPose(character: Character, anim: AnimName): void {
  character.play(anim, { once: true, fade: 0 });
  character.update(SETTLE_SECONDS);
}

/** Straight-line walk between two marks, facing the way it goes; holds at the ends. */
function walk(character: Character, from: Vec2, to: Vec2, cue: ActorCue, local: number): void {
  const start = cue.walkFrom ?? 0;
  const time = cue.walkTime ?? 1;
  const k = Math.min(1, Math.max(0, (local - start) / time));
  const root = character.root;
  root.position.x = from[0] + (to[0] - from[0]) * k;
  root.position.z = from[1] + (to[1] - from[1]) * k;
  root.rotation.y = Math.atan2(to[0] - from[0], to[1] - from[1]);
}
