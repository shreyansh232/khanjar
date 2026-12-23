// Staged actors for cutscenes: people created for a scene (or Arman's own body, borrowed), placed,
// turned, walked along straight marks and animated on cue. Everything staged is removed when the scene ends.
import type { Object3D } from 'three';
import { Armory, type Grip } from '../combat/armory';
import { SPEAR_SET_DOWN } from '../characters/template';
import type { AnimName, Character, GameContext, Player } from '../core/types';
import type { ActorCue, Vec2 } from './types';

/** The cue id that borrows the player's character instead of creating one. */
export const ARMAN = 'arman';
/** Long enough for any one-shot clip to finish. */
const SETTLE_SECONDS = 10;

interface Actor {
  readonly character: Character;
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
}

export class Stage {
  private readonly actors = new Map<string, Actor>();

  constructor(private readonly ctx: GameContext, private readonly player: Player) {}

  /** Brings on this shot's cast; actors from earlier shots stay unless `clear` is set. */
  enter(cues: readonly ActorCue[], clear: boolean): void {
    if (clear) this.clear();
    for (const actor of this.actors.values()) actor.cue = null;
    for (const cue of cues) {
      const actor = this.actors.get(cue.id) ?? this.add(cue);
      actor.cue = cue;
      actor.started = 0;
      if (cue.grip) actor.grip = cue.grip;
      const root = actor.character.root;
      if (cue.at) root.position.set(cue.at[0], cue.y ?? 0, cue.at[1]);
      if (cue.facing !== undefined) root.rotation.y = cue.facing;
      if (cue.held) holdEndPose(actor.character, cue.held);
    }
  }

  /** Advances cues `local` seconds into the shot, then every actor's animation by `dt`. */
  update(dt: number, local: number): void {
    for (const actor of this.actors.values()) {
      if (actor.cue) this.perform(actor, actor.cue, local);
      actor.character.update(dt);
      actor.armory.show(actor.grip);
      if (actor.spear && actor.grip === 'talwar') actor.spear.visible = false;
    }
  }

  /** Removes everyone created for the scene; a borrowed body is left for its owner to put back. */
  clear(): void {
    for (const actor of this.actors.values()) {
      actor.character.setLimbTargets(null);
      if (!actor.borrowed) this.ctx.scene.remove(actor.character.root);
    }
    this.actors.clear();
  }

  private add(cue: ActorCue): Actor {
    const borrowed = cue.id === ARMAN;
    if (!borrowed && !cue.role) throw new Error(`staged actor ${cue.id} needs a role on its first cue`);
    const character = borrowed ? this.player.character : this.ctx.characters.create(cue.role!, cue.seed ?? 0);
    if (!borrowed) this.ctx.scene.add(character.root);
    const actor: Actor = {
      character, armory: new Armory(character.root), spear: character.root.getObjectByName(SPEAR_SET_DOWN), borrowed, grip: 'none', cue, started: 0,
    };
    this.actors.set(cue.id, actor);
    return actor;
  }

  private perform(actor: Actor, cue: ActorCue, local: number): void {
    const anims = cue.anims ?? [];
    while (actor.started < anims.length && anims[actor.started].t <= local) {
      const { anim, once } = anims[actor.started];
      actor.character.play(anim, { once, fade: 0.25 });
      actor.started += 1;
    }
    if (cue.at && cue.walkTo) walk(actor.character, cue.at, cue.walkTo, cue, local);
  }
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
  if (k > 0 && k < 1) character.matchSpeed(Math.hypot(to[0] - from[0], to[1] - from[1]) / time);
}
