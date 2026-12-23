// Always-on beds and music layers, all driven by world state: crowd murmur at street level,
// wind and pigeons on the roofs, a faint tanpura when guards grow suspicious, and dhol only
// during open combat. The mix follows the player, so it needs no events beyond combat start/end.
import type { Mission, Player } from '../core/types';
import type { AudioEngine } from './engine';
import { onGameEvent } from './listen';
import { ambienceMix, tensionLevel } from './mix';

const AUDIO_URL = `${import.meta.env.BASE_URL}assets/audio/`;
/** Peak levels after the mix curves; set against the loudness of each recording. */
const LEVEL = { crowd: 5, wind: 0.15, birds: 2, drums: 0.35, tension: 0.12 };
/** Seconds for a layer to settle toward its new level. */
const SMOOTHING = 0.8;

function fadeTo(engine: AudioEngine, layer: string, gain: GainNode | null, target: number): void {
  engine.debug.levels[layer] = target;
  gain?.gain.setTargetAtTime(target, engine.context?.currentTime ?? 0, SMOOTHING);
}

/** Starts the layers (after the context is unlocked) and returns the per-frame mix update. */
export async function startAmbience(engine: AudioEngine, player: Player, mission: Mission): Promise<(() => void) | null> {
  const ctx = engine.context;
  if (!ctx) return null;
  await Promise.all([
    engine.decode('amb_wind', `${AUDIO_URL}sfx/amb_wind.mp3`),
    engine.decode('amb_pigeons', `${AUDIO_URL}sfx/amb_pigeons.mp3`),
    engine.decode('panic_bed', `${AUDIO_URL}sfx/panic_bed.mp3`),
    engine.decode('dhol', `${AUDIO_URL}dhol.mp3`),
  ]);
  const crowd = engine.stream(`${AUDIO_URL}bazaar.mp3`, 'ambience');
  const tension = engine.stream(`${AUDIO_URL}tanpura.mp3`, 'music');
  const wind = engine.loop('amb_wind', 'ambience');
  const birds = engine.loop('amb_pigeons', 'ambience');
  const drums = engine.loop('dhol', 'music');

  let combat = false;
  onGameEvent('combatStart', () => { combat = true; });
  onGameEvent('combatEnd', () => { combat = false; });

  return () => {
    const mix = ambienceMix(player.position.y, player.onRoof);
    fadeTo(engine, 'crowd', crowd, mix.crowd * LEVEL.crowd);
    fadeTo(engine, 'wind', wind, mix.wind * LEVEL.wind);
    fadeTo(engine, 'birds', birds, mix.birds * LEVEL.birds);
    fadeTo(engine, 'drums', drums, combat ? LEVEL.drums : 0);
    fadeTo(engine, 'tension', tension, tensionLevel(mission.detection) * LEVEL.tension);
  };
}
