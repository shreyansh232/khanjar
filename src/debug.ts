// Exposes live game objects on `window.__khanjar` so Playwright can drive and inspect the game.
import type { CollisionWorld } from './core/collision';
import type { Player } from './core/types';
import type { KhanjarMission } from './game/mission';

export interface DebugHandles {
  player: Player;
  mission: KhanjarMission;
  collision: CollisionWorld;
}

declare global {
  interface Window {
    __khanjar?: DebugHandles;
  }
}

export function exposeDebug(handles: DebugHandles): void {
  window.__khanjar = handles;
}
