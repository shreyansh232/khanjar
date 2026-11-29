// Exposes live game objects on `window.__khanjar` so Playwright can drive and inspect the game.
import type { PerspectiveCamera } from 'three';
import type { CollisionWorld } from './core/collision';
import type { AudioDebug } from './audio/engine';
import type { Player } from './core/types';
import type { KhanjarMission } from './game/mission';

export interface DebugHandles {
  player: Player;
  mission: KhanjarMission;
  collision: CollisionWorld;
  camera: PerspectiveCamera;
  /** When set (by tests and review tools), positions the camera after gameplay each frame. */
  cameraOverride?: (camera: PerspectiveCamera) => void;
  /** Audio counters for tests: what has played and the AudioContext state. */
  audio?: AudioDebug;
  /** Slow motion for review tools: game time advances at this fraction of real time. */
  timeScale?: number;
}

declare global {
  interface Window {
    __khanjar?: DebugHandles;
  }
}

export function exposeDebug(handles: DebugHandles): DebugHandles {
  window.__khanjar = handles;
  return handles;
}
