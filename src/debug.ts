// Exposes live game objects on `window.__khanjar` so Playwright can drive and inspect the game.
import type { CollisionWorld } from './core/collision';
import type { Mission, Player } from './core/types';

export interface DebugHandles {
  player: Player;
  mission: Mission;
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
