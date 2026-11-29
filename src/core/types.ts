// Shared contracts between modules. Each area (world, characters, player, game)
// implements one of these; main.ts wires them together.
import type { Object3D, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import type { CollisionWorld } from './collision';
import type { Surface } from './events';
import type { Input } from './input';

/** `climb` is one hand-over-hand hop (play once per hold); `hang` holds still on a wall; `roll` breaks a hard landing. */
export type AnimName = 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'climb' | 'hang' | 'roll' | 'stab' | 'die';
export type CharacterRole = 'player' | 'civilian' | 'guard' | 'target';

/** World-space points for hands and feet to reach (climbing); missing limbs keep their animated pose. */
export type LimbTargets = Partial<Record<'handL' | 'handR' | 'footL' | 'footR', Vector3>>;

export interface Character {
  /** Root to add to the scene. Feet at local y=0, facing local +Z. */
  readonly root: Object3D;
  /** Crossfade to an animation. `once` plays it a single time and holds the last frame. */
  play(name: AnimName, opts?: { once?: boolean; fade?: number }): void;
  /** Scales the walk/run cycle so the feet keep pace with this ground speed (m/s); no-op otherwise. */
  matchSpeed(metersPerSecond: number): void;
  /** Pins hands/feet to world points on top of the animation (null releases them). */
  setLimbTargets(targets: LimbTargets | null): void;
  update(dt: number): void;
}

export interface CharacterFactory {
  /** `seed` picks a deterministic visual variant (clothes, colours, model). */
  create(role: CharacterRole, seed: number): Character;
}

export type PlayerMode = 'ground' | 'air' | 'climb' | 'action' | 'dead';
export type Gait = 'idle' | 'walk' | 'run';

export interface Player {
  readonly character: Character;
  /** Feet position, world space. */
  readonly position: Vector3;
  /** Facing angle around Y; 0 faces +Z. */
  yaw: number;
  readonly mode: PlayerMode;
  readonly gait: Gait;
  /** True while standing on a building roof or plank. */
  readonly onRoof: boolean;
  /** What the feet are on (for footstep sounds). */
  readonly surface: Surface;
  /** Plays the stab and locks controls briefly; `onHit` fires at the blade contact frame. */
  performStab(onHit: () => void): void;
  /** Leaps down onto someone below at `at` (their feet); `onHit` fires on landing. */
  performLeapStrike(at: Vector3, onHit: () => void): void;
  /** Caught by guards: plays death, controls stop. */
  kill(): void;
  /** Places the player (used by restart and e2e); `yaw` also turns the player and camera to face it. */
  teleport(x: number, y: number, z: number, yaw?: number): void;
  update(dt: number): void;
}

export interface Renderer {
  readonly renderer: WebGLRenderer;
  render(scene: Scene, camera: PerspectiveCamera): void;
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
