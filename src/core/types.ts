// Shared contracts between modules. Each area (world, characters, player, game)
// implements one of these; main.ts wires them together.
import type { Object3D, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import type { Palette } from '../characters/dye';
import type { CollisionWorld } from './collision';
import type { Surface } from './events';
import type { Input } from './input';

/** `climb` is one hand-over-hand hop (play once per hold); `hang` holds braced on a wall; `roll` breaks a hard landing. */
export type AnimName = 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'climb' | 'hang' | 'roll' | 'stab' | 'die'
  | CombatAnim | StoryAnim | MoveAnim | GroundAnim | VaultAnim;
/** Over something at a run, named by the leg that leads; with `Hand`, a hand on its top. */
export type VaultAnim = 'vaultR' | 'vaultL' | 'vaultHandR' | 'vaultHandL';
/**
 * `land` takes the weight of a hard landing: down on the knees and up again; `sneak` creeps. On a wall, `hangFree` hangs
 * with the legs below him (under a deep eave), `reachUpR` / `reachUpL` climb one hold up, that hand leading (`reachDown…` one down), `mantle`
 * takes him over the top (`lowerOver` back again), and `shimmy…` take a step along the ledge to his right or left.
 */
export type MoveAnim = 'land' | 'sneak' | 'hangFree' | 'reachUpR' | 'reachUpL' | 'reachDownR' | 'reachDownL' | 'mantle' | 'lowerOver' | ShimmyAnim;
export type ShimmyAnim = 'shimmyR' | 'shimmyL' | 'shimmyFreeR' | 'shimmyFreeL';
/** Captured starts and stops, shown by the ground covered. A `Mirrored` one comes down on the other foot. */
export type GroundAnim = 'startRun' | 'stopRun' | 'stopRunMirrored' | 'stopSprint' | 'stopSprintMirrored'
  | 'stopWalk' | 'stopWalkMirrored';
/** Cutscene poses: `kneel` crouches low beside someone, `talk` gestures while speaking. */
export type StoryAnim = 'kneel' | 'talk';
/**
 * Melee. `guard` is the fighting stance; `slash1..3` the talwar chain and `stab`, `jab`, `cross` the khanjar
 * chain; `heavy` a slow telegraphed blow and `answer` a guard's quick cut back; `counter` and `finisher` are
 * killing moves; `shove` breaks a guard; `stagger` is a broken guard; `dodge` a quick evasive roll.
 */
export type CombatAnim = 'guard' | 'block' | 'slash1' | 'slash2' | 'slash3' | 'jab' | 'cross' | 'heavy' | 'counter'
  | 'answer' | 'finisher' | 'shove' | 'hitChest' | 'hitHead' | 'knockback' | 'stagger' | 'dodge';
/** `brute`, `agile` and `archer` are guard archetypes with their own look and fighting style. */
export type CharacterRole = 'player' | 'civilian' | 'guard' | 'brute' | 'captain' | 'agile' | 'archer' | 'target';

/** Where a cut has to cross, in the world, and how far the arm is turned that way (0..1: all the way at contact). */
export interface Cut { at: Vector3; weight: number }

/** What a man's drawn blade can be laid on: whatever is from `near` to `far` m of his sword shoulder. */
export interface Span { shoulder: Vector3; near: number; far: number }

/** Where a blow lands on a man: head and shoulder, the body, a leg, or the blade he meets it with. */
export type Landing = 'high' | 'mid' | 'low' | 'blade';

/** World-space points for hands and feet to reach (climbing); missing limbs keep their animated pose. */
export type LimbTargets = Partial<Record<'handL' | 'handR' | 'footL' | 'footR', Vector3>> & {
  /** Where the pelvis goes, and the point the torso leans toward (a climber hugging a wall). */
  pelvis?: Vector3;
  chest?: Vector3;
  /** Hands are laid flat on a wall that faces this way (unit), fingers up; on a top (it faces up), fingers ahead. */
  palm?: Vector3;
  /** How far the limbs are on their way from the animated pose to their targets, 0..1; missing: all the way. */
  ease?: number;
  /** The same for each limb by itself. */
  share?: Partial<Record<'handL' | 'handR' | 'footL' | 'footR', number>>;
  /** Limbs given a share are that far on their points at once: the move times its holds itself. */
  firm?: boolean;
  /** The clip has the bend of elbow and knee and the turn of hand and sole: a pin only moves their ends. */
  posed?: boolean;
  /** A cut that lands is turned onto the man in front of him. */
  cut?: Cut;
  /**
   * A climb posed by a clip: the trunk, elbows and knees are the clip's own, and each limb is on its hold exactly as far as
   * `share` says. A foot given a share and no point stands where `wall` puts the place the clip has it.
   */
  wall?: Wall;
};

/** The stone a clip's climb is on. */
export interface Wall {
  /** Out of the stone (unit), and a point on its face. */
  readonly normal: Vector3;
  readonly face: Vector3;
  /** Writes into `out` where his ankle stands when the clip has it at `ankle`: on the stone, or on a ledge there. */
  foothold(ankle: Vector3, out: Vector3): void;
  /** Where his ankles are as posed, kept by whoever poses him: the next move starts from there. */
  readonly soles: Record<'L' | 'R', Vector3>;
  /** How far each limb is on its hold, written by the pins: a hold out of a limb's reach is let go. */
  readonly on: Record<'handL' | 'handR' | 'footL' | 'footR', number>;
}

/** A step he throws himself into: the way his body still has to go (world, ground plane) and the seconds until his front foot must be down. */
export interface LongStep { x: number; z: number; left: number; into: AnimName }

/** A man who has fallen, to be taken by the shoulders. */
export interface Limp {
  readonly hips: Vector3;
  readonly shoulders: Vector3;
  /** Holds his shoulders at `at`, followed as it moves; null lets him go. */
  hold(at: Vector3 | null): void;
}

export interface Character {
  /** Null while he holds himself up. */
  readonly limp: Limp | null;
  /** Root to add to the scene. Feet at local y=0, facing local +Z. */
  readonly root: Object3D;
  /** Crossfade to an animation. `once` plays it a single time and holds the last frame. */
  /** With `at`, given every frame, it shows that moment of the clip (s) instead of running on by itself. */
  play(name: AnimName, opts?: { once?: boolean; fade?: number; at?: number }): void;
  /** Walks on the spot at this speed, m/s. A body whose root is moved needs no telling: it steps as it travels. */
  matchSpeed(metersPerSecond: number): void;
  /** Puts a sack on his right shoulder, swung up from `from` on the ground when given, or takes it off him. */
  shoulder(carrying: boolean, from?: Vector3): void;
  /** Bends to set the sack on his shoulder down at his right side; it is the caller's to take it off him after. */
  lowerLoad(): void;
  /** Where the sack on his shoulder is in the world, into `out`; false when he has none. */
  loadAt(out: Vector3): boolean;
  /** His left hand put out to `at`, palm forward, or holding a paper whose face looks along `paper`; null: it goes back. */
  holdOut(at: { x: number; y: number; z: number } | null, paper?: { x: number; y: number; z: number }): void;
  /** Pins hands/feet to world points on top of the animation (null releases them). */
  setLimbTargets(targets: LimbTargets | null): void;
  /**
   * Plants his feet on the ground `ground` reports (its height at x, z, looking no higher than y); null: feet follow the clip.
   * Killed on such ground he falls onto it, kept out of what `solid` reports (walls, carts).
   */
  standOn(ground: ((x: number, z: number, y: number) => number) | null, solid?: (x: number, y: number, z: number) => boolean): void;
  /** Called as each foot lands while he walks or runs, with his ground speed, m/s. */
  onFootfall(listener: (foot: 'left' | 'right', speed: number) => void): void;
  /** Where in the stride his legs are, or were when a clip took them: 0 as the left foot lands, .5 about as the right does. */
  readonly stridePhase: number;
  /** When his legs next step, they take the stride up from `phase`. */
  stepFrom(phase: number): void;
  /**
   * Rocks the body: `push` is the way he is driven (world, ground plane), `force` 1 for a solid cut. A blow says where it
   * lands `on` him, and he gives there; without one it is a bump or a stumble. `met`: where his blade met another's.
   */
  flinch(push: { x: number; z: number }, force: number, on?: Landing, met?: Vector3): void;
  /** Where on him, in the world, a blow that lands `on` him goes; `left`: it comes from his left. */
  part(on: Landing, left: boolean): Vector3;
  /** What his blade reaches as he stands now; null with none drawn. */
  bladeSpan(): Span | null;
  /** Takes a landing at `impact` m/s in the knees. */
  absorb(impact: number): void;
  /** Tells his feet of a long step into the move `into`, every frame he is on his way: how far he still goes, and in how long, s. */
  lunge(step: LongStep): void;
  /** A blow that will play as `into` is due in `left` s of a wind-up of `of` s: told every frame, he gathers for it. */
  gather(left: number, of: number, into: AnimName): void;
  /** Turns his head and shoulders toward a point while he is free to look about; null: straight ahead. */
  lookAt(point: { x: number; y: number; z: number } | null): void;
  update(dt: number): void;
}

export interface CharacterFactory {
  /** `seed` picks a deterministic visual variant (clothes, colours, model). `dyes`: pieces the story colours itself. */
  create(role: CharacterRole, seed: number, dyes?: Palette): Character;
}

export type PlayerMode = 'ground' | 'air' | 'climb' | 'action' | 'dead';

export interface Stance {
  /** Ground point to face while standing (the locked enemy), or null. */
  face: { x: number; z: number } | null;
  /** Everyone fighting him (ground points), for the camera to keep in view. */
  threats?: ReadonlyArray<{ x: number; z: number }>;
}

/** One frame of a scripted player move. */
export interface ActionStep {
  /** A long step into the move `into`: metres still to go along `face`, and the seconds until his front foot must be down. */
  lunge?: { metres: number; left: number; into: AnimName };
  /** Where the body should be now, or null to move under physics (standing moves, rolls). */
  position: { x: number; y: number; z: number } | null;
  /** Horizontal velocity to hold while under physics; standing still when absent. */
  drive?: { x: number; z: number };
  /** Facing to hold this frame (strikes turn onto their target). */
  face?: number;
  anim: AnimName;
  /** The moment of the clip to show, s, for a move whose pose goes with where he is; the clip runs by itself when absent. */
  clipTime?: number;
  /** Hands and feet held to the world this frame. */
  limbs?: LimbTargets;
  /** His cut, turned onto the man in front of him. */
  cut?: Cut;
  /** True once the move is over and normal control resumes. */
  done: boolean;
}

/** A timed move that takes control of the player's body until it reports `done`. */
export interface PlayerAction {
  update(dt: number): ActionStep;
}
/** `sneak` is creeping, still or on the move. */
export type Gait = 'idle' | 'walk' | 'run' | 'sneak';

/** A view set up for a moment: where the lens stands and what it looks at. */
export interface Shot { readonly eye: Vector3; readonly at: Vector3 }

export interface Player {
  readonly character: Character;
  /** Feet position, world space. */
  readonly position: Vector3;
  /** Facing angle around Y; 0 faces +Z. */
  yaw: number;
  /** The yaw the movement keys are read against: the mouse's, however far the lens has swung to see past a pier. */
  readonly controlYaw: number;
  /** The most he can walk just now, m/s, while something weighs him down or holds him; null: as he likes. */
  pace: number | null;
  readonly mode: PlayerMode;
  readonly gait: Gait;
  /** Running with the free-run keys held, so that he takes gaps and walls himself. */
  readonly freeRunning: boolean;
  /** A hand of his is on a wall, a ledge or an edge he is getting over: nothing can be held in it. */
  readonly clinging: boolean;
  /** True while standing on a building roof or plank. */
  readonly onRoof: boolean;
  /** What the feet are on (for footstep sounds). */
  readonly surface: Surface;
  /** In a fight: idles in the fighting stance facing `face`, walks at most, and leaves Space to the dodge. */
  stance: Stance | null;
  /** Combat claims Space for the dodge roll (an archer is drawing): Space does not jump. */
  reserveSpace: boolean;
  /**
   * Hands the body to a scripted move (strike, block, dodge, flinch). Refused while dead or climbing, and while
   * another move runs unless `interrupt` is set. Returns true when the move started.
   */
  perform(action: PlayerAction, interrupt?: boolean): boolean;
  /** Leaps down onto someone below at `at` (their feet); `onHit` fires on landing. False if busy or dead. */
  performLeapStrike(at: Vector3, onHit: () => void): boolean;
  /** Caught by guards: plays death, controls stop. */
  kill(): void;
  /** Places the player (used by restart and e2e); `yaw` also turns the player and camera to face it. */
  teleport(x: number, y: number, z: number, yaw?: number): void;
  /**
   * Puts the camera straight behind the player's facing, clear of walls and with the player framed, with no
   * smoothing lag (call when a cutscene hands control back).
   */
  resetCamera(): void;
  /**
   * The view turns for `seconds` to `at`, or to him from one side, or as `shot` has it; the keys stay as they are, and
   * the mouse ends it.
   */
  glance(seconds: number, at?: Vector3, shot?: Shot): void;
  /** Moves a shot that is still on to another; one the mouse has ended stays ended. */
  reframe(shot: Shot): void;
  /** Whom he attends to: he turns to face him and looks at him, whatever the keys and the camera do. */
  attending: Vector3 | null;
  /** Tells the camera a little more of the scenery round him: call every frame, on the title and in cutscenes too. */
  readScenery(dt: number): void;
  update(dt: number): void;
}

export interface Renderer {
  readonly renderer: WebGLRenderer;
  /** Fewer pixels have not been enough: the scene itself is too much for this machine. */
  readonly strained: boolean;
  /**
   * Begins, in the background, with what is slow the first time for all that stands in `scene` so far, and tells `progress`
   * how far it is (0..1). Every light has to be there already. Call once.
   */
  prepare(scene: Scene, camera: PerspectiveCamera, progress: (share: number) => void): void;
  /** Does the same for what has come since, and draws everything once, a little at a time. Call once, before `render`. */
  rehearse(): Promise<void>;
  /** While another picture quality is made ready, which takes seconds, nothing may be drawn and nothing in the scene may change. */
  readonly changingQuality: boolean;
  /** Shows the picture drawn ahead, or draws one now. */
  render(scene: Scene, camera: PerspectiveCamera): void;
  /** Draws the next picture without showing it, so that the graphics card is at work before the screen is ready for it. */
  drawAhead(scene: Scene, camera: PerspectiveCamera): void;
  resize(width: number, height: number): void;
}

export type MissionState = 'title' | 'stalk' | 'escape' | 'complete' | 'failed';

export interface Mission {
  readonly state: MissionState;
  /** 0..1 — how close the most alert guard is to spotting the player. */
  readonly detection: number;
  /** True when the player is hidden in a crowd. */
  readonly blended: boolean;
  update(dt: number): void;
}

export interface GameContext {
  scene: Scene;
  camera: PerspectiveCamera;
  collision: CollisionWorld;
  input: Input;
  characters: CharacterFactory;
}
