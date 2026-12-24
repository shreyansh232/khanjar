// The vocabulary scene scripts are written in: shots, subtitles, cards and staged actors.
import type { Object3D } from 'three';
import type { Grip } from '../combat/armory';
import type { CutsceneId } from '../core/events';
import type { AnimName, CharacterRole } from '../core/types';
import type { CameraKey, Ease, Vec3 } from './keyframes';
import type { Operator } from './operator';
import type { Pin } from './pins';
import type { Sheet } from './sheets';
import type { Line } from './timeline';

export type Vec2 = readonly [x: number, z: number];

/** An animation started `t` seconds into the shot. */
export interface AnimCue {
  readonly t: number;
  readonly anim: AnimName;
  readonly once?: boolean;
}

/**
 * One actor's part in a shot. The first cue for an `id` in a scene must give a `role` (and seed); later
 * cues move or re-animate the same person. The ids `arman` and `mark` borrow the living bodies of the player and
 * Rai Mukund.
 */
export interface ActorCue {
  readonly id: string;
  readonly role?: CharacterRole;
  readonly seed?: number;
  /** Placed here (feet, y = 0 unless `y` is given) when the shot starts. */
  readonly at?: Vec2;
  readonly y?: number;
  /** Facing angle around Y; 0 faces +Z (north), π/2 faces +X (west). */
  readonly facing?: number;
  /** Walks in a straight line from `at` to here, starting `walkFrom` seconds in and taking `walkTime`. */
  readonly walkTo?: Vec2;
  readonly walkFrom?: number;
  readonly walkTime?: number;
  readonly anims?: readonly AnimCue[];
  /** Starts the shot already at the end of this one-shot animation (a body that has fallen). */
  readonly held?: AnimName;
  /** Who (an actor's id) or what point he looks at; null lets the animation hold his head. Lasts until changed. */
  readonly look?: string | Vec3 | null;
  /** He lies on his back with his head raised, and looks from there. Lasts until changed. */
  readonly headUp?: boolean;
  /** What is in the right hand (default: nothing drawn). */
  readonly grip?: Grip;
}

/** A sound `t` seconds into the shot; `at` places it in the world. */
export interface SoundCue {
  readonly t: number;
  readonly sound: string;
  readonly at?: Vec3;
  readonly gain?: number;
  readonly rate?: number;
}

/** A name card in the manuscript style: a title, with a smaller line under it. */
export interface Card {
  readonly title: string;
  readonly subtitle?: string;
}

/** `night`: filmed by day, printed dark and cold, the way old films made night. */
export type Grade = 'night';

export interface Shot {
  readonly duration: number;
  /** The shot stays on its last moment until this holds, within reason: what the next one shows may still be on its way. */
  readonly waitFor?: () => boolean;
  /**
   * Camera keys (with `anchor` their positions are offsets from that live point), or a function that has the operator
   * find a setup once the actors are in place: use that wherever the walls are not known when the scene is written.
   */
  readonly camera: readonly CameraKey[] | ((operator: Operator) => readonly CameraKey[]);
  /** How hand-held the camera is: 0 on a tripod, 1 on a shoulder (default for setups the operator finds). */
  readonly handheld?: number;
  /** The camera turns with this actor's face as it moves (someone falls); half as far when others share the picture. */
  readonly follow?: string;
  /** The actor whose face stays sharp while the edges of the frame soften. */
  readonly focus?: string;
  /** The actor the lamp is on when nobody is in focus. */
  readonly lit?: string;
  readonly ease?: Ease;
  /** A point the camera rides along with, read every frame (e.g. a walking man). */
  readonly anchor?: () => Vec3;
  /** With an anchor: the camera keys are in its turning frame (+Z ahead), following this facing smoothly. */
  readonly anchorYaw?: () => number;
  /** Pulls the camera in front of any wall between it and what it looks at (for live, moving framing). */
  readonly keepClear?: boolean;
  /** Moves something of the scene's own, `local` seconds into the shot (a bird in flight). */
  readonly each?: (local: number) => void;
  /** What is heard, and when: a bank of audio/banks.ts or `music:<phrase>`. */
  readonly sounds?: readonly SoundCue[];
  readonly lines?: readonly Line[];
  /** Sheets of paper that fill the frame in place of the set. */
  readonly sheets?: readonly Sheet[];
  /** Names held against places in the picture. */
  readonly pins?: readonly Pin[];
  readonly card?: Card;
  readonly grade?: Grade;
  /** Removes the staged actors of earlier shots before this shot's cast arrives. */
  readonly clearCast?: boolean;
  readonly cast?: readonly ActorCue[];
  /** Nobody out but the actors: whoever is in the world today is hidden (needs the scene's `clearSet`). */
  readonly emptyStreets?: boolean;
  /** How fast the world (crowd, patrols, the mark, staged actors) moves: 1 normal, 0.3 slow motion. */
  readonly worldSpeed?: number;
  /** Nothing but black behind the card and the lines. */
  readonly black?: boolean;
  /** Seconds fading up from black at the start / down to black at the end. */
  readonly fadeIn?: number;
  readonly fadeOut?: number;
  /** Letterbox bars slide away during the last `release` seconds (handing over to play). */
  readonly release?: number;
}

/** A shot, or a function that builds it when it starts (for framing that depends on where things fell). */
export type ShotSource = Shot | (() => Shot);

/** Keeps passers-by out of a close scene: anyone but `keep` within `radius` of `around` is hidden. */
export interface SetClearing {
  readonly around: () => Vec3;
  readonly radius: number;
  readonly keep: readonly Object3D[];
}

export interface Scene {
  readonly id: CutsceneId;
  readonly shots: readonly ShotSource[];
  readonly clearSet?: SetClearing;
  /** Runs when the scene ends, played out or skipped: hand the world back to play. */
  readonly finish?: () => void;
}
