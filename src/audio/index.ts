// Audio entry point: unlocks Web Audio on the player's first gesture, then wires footsteps,
// movement and combat sounds, ambience and mission stingers to the player and the event bus.
import type { PerspectiveCamera } from 'three';
import { Vector3 } from 'three';
import { events } from '../core/events';
import type { Mission, Player } from '../core/types';
import { startAmbience } from './ambience';
import { listenCombat } from './combat';
import { AudioEngine, type AudioDebug } from './engine';
import { listenFear } from './fear';
import type { Listener } from './mix';
import { listenMovement, startFootsteps } from './movement';

/** The mission as audio reads it: `fleeing` is how many civilians are running from a scare. */
export interface AudioDeps { player: Player; mission: Mission & { readonly fleeing: number }; camera: PerspectiveCamera }

export function createAudio({ player, mission, camera }: AudioDeps): AudioDebug {
  const heading = new Vector3();
  const listener = (): Listener => {
    camera.getWorldDirection(heading);
    return { x: camera.position.x, y: camera.position.y, z: camera.position.z, fx: heading.x, fz: heading.z };
  };
  const engine = new AudioEngine(listener);
  const stepper = startFootsteps(engine, player);
  let mixAmbience: (() => void) | null = null;

  listenMovement(engine);
  listenCombat(engine);
  const fear = listenFear(engine, listener, () => mission.fleeing);
  events.on('missionState', ({ state }) => {
    if (state === 'complete') engine.play('stinger_complete', { gain: 0.7 });
    if (state === 'failed') engine.play('stinger_failed', { gain: 0.8 });
  });

  let started = false;
  const unlock = (): void => {
    void engine.unlock().then((ctx) => {
      if (ctx.state !== 'running' || started) return;
      started = true;
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      return startAmbience(engine, player, mission).then((update) => { mixAmbience = update; });
    });
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);

  const frame = (): void => {
    stepper();
    mixAmbience?.();
    fear();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  return engine.debug;
}
