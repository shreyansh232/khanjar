// Audio entry point: unlocks Web Audio on the player's first gesture, then wires footsteps,
// movement and combat sounds, ambience and mission stingers to the player and the event bus.
import type { PerspectiveCamera } from 'three';
import { Vector3 } from 'three';
import { events } from '../core/events';
import type { Mission, Player } from '../core/types';
import { startAmbience } from './ambience';
import { listenCombat } from './combat';
import { AudioEngine, type AudioDebug } from './engine';
import { listenMovement, startFootsteps } from './movement';

export interface AudioDeps { player: Player; mission: Mission; camera: PerspectiveCamera }

export function createAudio({ player, mission, camera }: AudioDeps): AudioDebug {
  const heading = new Vector3();
  const engine = new AudioEngine(() => {
    camera.getWorldDirection(heading);
    return { x: camera.position.x, y: camera.position.y, z: camera.position.z, fx: heading.x, fz: heading.z };
  });
  const stepper = startFootsteps(engine, player);
  let mixAmbience: (() => void) | null = null;

  listenMovement(engine);
  listenCombat(engine);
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
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  return engine.debug;
}
