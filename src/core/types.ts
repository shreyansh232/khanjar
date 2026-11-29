// Shared contracts between modules. Each area (world, characters, player, game)
// implements one of these; main.ts wires them together.
import type { Object3D, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import type { CollisionWorld } from './collision';
import type { Input } from './input';

export type AnimName = 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'climb' | 'stab' | 'die';
export type CharacterRole = 'player' | 'civilian' | 'guard' | 'target';

export interface Character {
  /** Root to add to the scene. Feet at local y=0, facing local +Z. */
  readonly root: Object3D;
  /** Crossfade to an animation. `once` plays it a single time and holds the last frame. */
  play(name: AnimName, opts?: { once?: boolean; fade?: number }): void;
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
  /** Plays the stab and locks controls briefly; `onHit` fires at the blade contact frame. */
  performStab(onHit: () => void): void;
  /** Caught by guards: plays death, controls stop. */
  kill(): void;
  /** Places the player (used by restart and e2e). */
  teleport(x: number, y: number, z: number): void;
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
