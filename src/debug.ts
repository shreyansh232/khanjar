// Exposes live game objects on `window.__khanjar` so Playwright can drive and inspect the game.
import type { PerspectiveCamera, WebGLRenderer } from 'three';
import type { CollisionWorld } from './core/collision';
import type { AudioDebug } from './audio/engine';
import type { Player } from './core/types';
import type { KhanjarMission } from './game/mission';
import type { StoryView } from './story';

export interface DebugHandles {
  player: Player;
  mission: KhanjarMission;
  collision: CollisionWorld;
  camera: PerspectiveCamera;
  /** When set (by tests and review tools), positions the camera after gameplay each frame. */
  cameraOverride?: (camera: PerspectiveCamera) => void;
  /** Audio counters for tests: what has played and the AudioContext state. */
  audio?: AudioDebug;
  /** Which cutscene plays and which have played. */
  story?: StoryView;
  /** For tools that read draw calls and GPU resource counts (renderer.info). */
  renderer?: WebGLRenderer;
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
