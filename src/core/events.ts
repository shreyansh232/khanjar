// A tiny typed event bus for things that happen in the world, so systems such as audio and
// effects can react without the gameplay code knowing about them. Payload positions are world space.
// Add new events here with a clear name and payload; emitters and listeners share these types.

export interface Point { x: number; y: number; z: number }

export interface GameEvents {
  /** Player movement. `surface` is what was stood on: street, roof, plank or prop. */
  jump: { at: Point };
  land: { at: Point; speed: number; surface: Surface };
  roll: { at: Point };
  vault: { at: Point };
  /** A hand closed on a ledge while climbing (one per hand placement). */
  grip: { at: Point; hand: 'L' | 'R' };
  mantle: { at: Point };
  /** Mission flow. */
  missionState: { state: 'title' | 'stalk' | 'escape' | 'complete' | 'failed' };
  /** Combat (the combat system extends this list). */
  swing: { at: Point; weapon: Weapon };
  hit: { at: Point; weapon: Weapon; lethal: boolean; victim: 'guard' | 'civilian' | 'target' | 'player' };
  kill: { at: Point; victim: 'guard' | 'civilian' | 'target'; stealth: boolean };
  alert: { at: Point };
}

export type Surface = 'street' | 'roof' | 'plank' | 'prop';
export type Weapon = 'khanjar' | 'sword' | 'fists';
type Listener<K extends keyof GameEvents> = (payload: GameEvents[K]) => void;

class EventBus {
  private readonly listeners = new Map<keyof GameEvents, Set<Listener<never>>>();

  on<K extends keyof GameEvents>(name: K, listener: Listener<K>): () => void {
    const set = this.listeners.get(name) ?? new Set();
    set.add(listener as Listener<never>);
    this.listeners.set(name, set);
    return () => set.delete(listener as Listener<never>);
  }

  emit<K extends keyof GameEvents>(name: K, payload: GameEvents[K]): void {
    for (const listener of this.listeners.get(name) ?? []) (listener as Listener<K>)(payload);
  }
}

/** The game's single event bus. */
export const events = new EventBus();
