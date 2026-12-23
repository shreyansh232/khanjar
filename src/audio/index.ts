// Audio entry point: loads the banks, unlocks Web Audio on the player's first gesture, then keeps every part of the
// sound in step with the world. What a sound is made of and when it plays lives in the part it belongs to.
import type { PerspectiveCamera } from 'three';
import type { CollisionWorld } from '../core/collision';
import { events, type Archetype, type Point } from '../core/events';
import type { Mission, Player } from '../core/types';
import { startAmbience } from './ambience';
import { listenCombat } from './combat';
import { startDrone, type Watcher } from './drone';
import { AudioEngine, type AudioDebug } from './engine';
import { farOff } from './farOff';
import { listenFear } from './fear';
import { Hearing } from './hearing';
import { listenMovement, startBreath } from './movement';
import { Score, type Mood } from './music';
import { inDaftar } from './places';
import { listenScenes } from './scene';
import { startSteps } from './steps';
import { startVoices, type Speaker } from './voices';

interface AudibleGuard extends Watcher, Speaker { readonly archetype: Archetype }

/** The mission as audio reads it: who the guards are, where and in what mind, and how many people run from a scare. */
interface AudibleMission extends Mission {
  readonly fleeing: number;
  readonly guards: readonly AudibleGuard[];
}

export interface AudioDeps { player: Player; mission: AudibleMission; camera: PerspectiveCamera; collision: CollisionWorld }

/** A blow or a swing this close to a guard's feet is his, m. */
const BODY_REACH = 1.2;
/** The longest frame that counts as time passing, s. */
const LONGEST_FRAME = 0.1;

export function createAudio({ player, mission, camera, collision }: AudioDeps): AudioDebug {
  const ear = new Hearing(camera, collision);
  const engine = new AudioEngine(ear);
  const score = new Score(engine);
  const guards = (): readonly AudibleGuard[] => mission.guards;
  const world = { fighting: false, scene: false };

  void engine.load();
  listenMovement(engine);
  listenCombat(engine, (at) => archetypeAt(guards(), at));
  listenScenes(engine, score);
  events.on('cutsceneStart', () => { world.scene = true; });
  events.on('cutsceneEnd', () => { world.scene = false; });
  events.on('combatStart', () => { world.fighting = true; });
  events.on('combatEnd', ({ outcome }) => {
    world.fighting = false;
    if (outcome === 'won' && !world.scene) score.phrase('after');
  });
  events.on('missionState', ({ state }) => {
    if (state === 'complete') score.phrase('done');
    else if (state === 'failed') score.phrase('fallen');
    else if (state === 'stalk') score.hush(0.5);
  });

  /** The parts that run every frame, given the seconds since the last one. */
  const parts: ((dt: number) => void)[] = [
    startSteps(engine, player, guards),
    startVoices(engine, guards),
    listenFear(engine, ear.listener, () => mission.fleeing),
    () => engine.update(),
  ];
  const start = async (): Promise<void> => {
    const drone = startDrone(engine, ear, guards);
    const city = farOff(engine);
    parts.push((_) => drone(world.scene || mission.state === 'title' || world.fighting), (_) => city(world.scene || world.fighting));
    parts.push(...await Promise.all([startAmbience(engine, player, ear), startBreath(engine, player)]));
    await score.load();
    parts.push(() => score.update(moodOf(mission, world, player)));
  };
  onFirstGesture(engine, () => void start());

  let last = performance.now();
  const frame = (now: number): void => {
    const dt = Math.min(LONGEST_FRAME, (now - last) / 1000);
    last = now;
    requestAnimationFrame(frame); // first: one bad frame must not end the sound for good
    for (const part of parts) part(dt);
  };
  requestAnimationFrame(frame);
  return engine.debug;
}

function moodOf(mission: AudibleMission, world: { fighting: boolean; scene: boolean }, player: Player): Mood {
  if (world.scene || mission.state === 'title' || mission.state === 'complete' || mission.state === 'failed') return 'silence';
  if (world.fighting) return 'combat';
  if (mission.guards.some((g) => g.alive && (g.state === 'alert' || g.state === 'search'))) return 'hunt';
  // Nothing in the counting-room but a pen and two men breathing.
  return mission.state === 'stalk' && inDaftar(player.position) ? 'silence' : 'calm';
}

function archetypeAt(guards: readonly AudibleGuard[], at: Point): Archetype | null {
  const offset = (g: AudibleGuard): number => Math.hypot(g.position.x - at.x, (g.position.y - at.y) / 2, g.position.z - at.z);
  const nearest = guards.reduce<AudibleGuard | null>((best, g) => (!best || offset(g) < offset(best) ? g : best), null);
  return nearest && offset(nearest) < BODY_REACH ? nearest.archetype : null;
}

/** Browsers keep sound off until the player does something. */
function onFirstGesture(engine: AudioEngine, start: () => void): void {
  let started = false;
  const unlock = (): void => {
    void engine.unlock().then((running) => {
      if (!running || started) return;
      started = true;
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      start();
    });
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
  if (engine.context.state === 'running') unlock(); // an early press on the title page woke it
}
