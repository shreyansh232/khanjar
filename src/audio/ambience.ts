// The world's lasting sounds. Some are everywhere outdoors and follow where the listener is (the bazaar's murmur, wind,
// evening birds, the garrison behind its walls); some come from one place (the fountain, the drain, the pigeon loft).
// Indoors all of it is heard through stone.
import { events, type Point } from '../core/events';
import type { Player } from '../core/types';
import { airCutoff, OPEN_AIR, throughWall, type Space } from './acoustics';
import type { AudioEngine, Ear, Loop } from './engine';
import { ambienceMix, spatialize } from './mix';
import { DRAIN, FOUNTAIN, inDaftar, insideFort, LOFT, nearBazaar } from './places';

/** Peak levels, set against the loudness of each recording. */
const LEVEL = { crowd: 2.6, dusk: 0.3, wind: 0.16, garrison: 0.34, hall: 0.3 };
type Bed = keyof typeof LEVEL;
const FILES: Record<Exclude<Bed, 'crowd'>, string> = { dusk: 'amb_dusk', wind: 'amb_wind', garrison: 'amb_garrison', hall: 'amb_hall' };

const SPRINGS: readonly { name: string; file: string; at: Point; level: number; carries: number }[] = [
  { name: 'fountain', file: 'amb_fountain', at: FOUNTAIN, level: 0.5, carries: 1 },
  { name: 'drain', file: 'amb_river', at: DRAIN, level: 0.4, carries: 1 },
  { name: 'loft', file: 'amb_pigeons', at: LOFT, level: 1.6, carries: 0.8 },
];

/** Seconds for a bed to settle toward its new level, and between one look at the world and the next. */
const SMOOTHING = 0.6;
const LOOK_SECONDS = 0.1;
/** What is left of the outdoors from under a roof. */
const INDOORS = { gain: 0.4, cutoff: 900 };
/** The scene cue that sets how much of the world is heard. */
export const WORLD = 'world';
/** The world holds its breath in the counting-room. */
const HUSH = 0.18;

/** Starts the beds (after the context is unlocked) and returns the per-frame update. */
export async function startAmbience(engine: AudioEngine, player: Player, ear: Ear): Promise<() => void> {
  await Promise.all([...Object.values(FILES), ...SPRINGS.map((s) => s.file)].map((file) => engine.decode(file, `sfx/${file}`)));
  const beds = new Map<Bed, Loop | null>([['crowd', engine.stream('bazaar', 'ambience')]]);
  for (const [bed, file] of Object.entries(FILES)) beds.set(bed as Bed, engine.loop(file, 'ambience'));
  const springs = SPRINGS.map((s) => ({ ...s, loop: engine.loop(s.file, 'ambience') }));
  let lookedAt = -Infinity;
  /** What a scene leaves of the world: a night long ago has no bazaar in it. */
  let left = 1;
  events.on('sceneCue', ({ sound, gain }) => { if (sound === WORLD) left = gain ?? 1; });
  events.on('cutsceneEnd', () => { left = 1; });

  return () => {
    const now = engine.context.currentTime;
    if (now - lookedAt < LOOK_SECONDS) return;
    lookedAt = now;
    const hush = (inDaftar(player.position) ? HUSH : 1) * left;
    const roofed = isIndoors(ear.spaceNow(now));
    for (const [bed, level] of Object.entries(bedLevels(player, roofed)) as [Bed, number][]) {
      const outside = roofed && bed !== 'hall';
      settle(engine, bed, beds.get(bed), level * LEVEL[bed] * hush * (outside ? INDOORS.gain : 1), outside ? INDOORS.cutoff : OPEN_AIR);
    }
    for (const { name, at, level, carries, loop } of springs) {
      const { gain, pan, distance } = spatialize(ear.listener(), at, 0, carries);
      const wall = gain > 0.03 ? throughWall(ear.openTo(at)) : { gain: 0, cutoff: OPEN_AIR };
      settle(engine, name, loop, gain * wall.gain * level * hush, Math.min(wall.cutoff, airCutoff(distance)), pan);
    }
  };
}

const isIndoors = (space: Space): boolean => space === 'room' || space === 'hall' || space === 'tunnel';

/** 0..1 for each bed at the player's place in the world. */
function bedLevels({ position: { x, y, z }, onRoof }: Player, roofed: boolean): Record<Bed, number> {
  const height = ambienceMix(y, onRoof);
  const fort = insideFort(x, z);
  return {
    crowd: height.crowd * nearBazaar(x, z) * (1 - fort),
    dusk: 0.5 + 0.5 * height.birds,
    wind: height.wind,
    garrison: fort,
    hall: roofed ? fort : 0,
  };
}

function settle(engine: AudioEngine, name: string, loop: Loop | null | undefined, level: number, cutoff: number, pan = 0): void {
  engine.debug.levels[name] = level;
  if (!loop) return;
  const now = engine.context.currentTime;
  loop.fader.gain.setTargetAtTime(level, now, SMOOTHING);
  loop.air.frequency.setTargetAtTime(cutoff, now, SMOOTHING);
  loop.panner.pan.setTargetAtTime(pan, now, SMOOTHING / 2);
}
