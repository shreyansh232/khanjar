// The story layer: decides when a cutscene plays (after Begin, when the pigeon goes up, after the kill,
// on reaching the safehouse), freezes play while it runs and keeps the bazaar alive behind it.
// `?nocutscenes` in the URL turns every scene off.
import type { Object3D } from 'three';
import { timeWarp } from '../combat/timeWarp';
import { events, type CutsceneId } from '../core/events';
import type { GameContext, Player } from '../core/types';
import type { KhanjarMission } from '../game/mission';
import { reportFacts } from '../game/reportFacts';
import { onSafehouseRoof } from '../game/rules';
import { areHung } from '../loading/pictures';
import { PLAYER_SPAWN } from '../world/layout';
import { Director } from './director';
import { currentView } from './framing';
import type { FillLight } from './fillLight';
import type { FramedFace } from './operator';
import { CutsceneOverlay } from './overlay';
import { deedsOf } from './scripts/deeds';
import { ending } from './scripts/ending';
import { killScene } from './scripts/killScene';
import { pigeonFlight } from './scripts/pigeonFlight';
import { prologue } from './scripts/prologue';
import type { StoryRefs } from './scripts/refs';
import { sealScene } from './scripts/seal';
import { Stage } from './stage';
import type { Scene } from './types';

/** How far (m) from Arman's first step the opening looks out over the city. */
const CITY = 150;

export interface StoryView {
  /** The scene playing now, or null during play. */
  readonly playing: CutsceneId | null;
  /** Index of the shot on screen, -1 during play. */
  readonly shot: number;
  /** The faces the shot is about and how they sit in the frame (tests judge the camera work by it). */
  readonly framing: readonly FramedFace[];
  /** Everybody in the scene, by his id in the script (tests ask whether each of them is drawn). */
  readonly cast: ReadonlyMap<string, { readonly root: Object3D }>;
  /** Every scene that has played (or been skipped) since the page loaded, in order. */
  readonly seen: readonly CutsceneId[];
}

export interface Story extends StoryView {
  /** Starts a scene now (tests and review tools). */
  play(id: CutsceneId): void;
  /** Runs a frame of story; returns true while a scene owns the frame (skip player and mission updates). */
  update(dt: number): boolean;
}

/** Scenes that borrow Rai Mukund's body: moved by the world as well, it would lose the pose the scene gave it. */
const WITH_THE_MARK: ReadonlySet<CutsceneId> = new Set(['kill']);

export function createStory(ctx: GameContext, player: Player, mission: KhanjarMission, fill: FillLight): Story {
  const enabled = !new URLSearchParams(window.location.search).has('nocutscenes');
  const director = new Director(ctx, new Stage(ctx, { arman: player.character, mark: mission.target.character }), new CutsceneOverlay(), fill);
  const seen: CutsceneId[] = [];
  /** Scenes that play once per attempt; cleared when the contract restarts. */
  let thisRun = new Set<CutsceneId>();
  let queued: CutsceneId | null = null;
  let killedFromAbove = false;
  /** He died without having seen who it was. */
  let unawares = false;

  events.on('missionState', ({ state }) => {
    if (state !== 'stalk') return;
    thisRun = new Set();
    if (!seen.includes('prologue')) queued = 'prologue';
  });
  // The camera is re-seated behind the player (wall-checked) when any scene hands play back.
  events.on('cutsceneEnd', () => player.resetCamera());
  events.on('kill', ({ victim, how }) => {
    if (victim !== 'target') return;
    queued = 'kill';
    killedFromAbove = how === 'drop';
    unawares = mission.double.hall.unawares(how);
  });

  function due(): CutsceneId | null {
    if (queued) return queued;
    if (!seen.includes('pigeon') && mission.overlooked) return 'pigeon';
    if (!seen.includes('seal') && mission.state === 'stalk' && mission.hasPass && calm()) return 'seal';
    if (!thisRun.has('ending') && mission.state === 'escape' && onSafehouseRoof(player.position)) return 'ending';
    return null;
  }

  /** Nobody is fighting him or hunting him: a moment a scene may take. */
  function calm(): boolean {
    return !mission.combat.inFight && !mission.guards.some((g) => g.state === 'alert');
  }

  /** What the report turns on of what was done elsewhere in the contract. */
  function reportOf(): Parameters<typeof deedsOf>[2] {
    return {
      ...reportFacts(mission.trail), pass: mission.portering.snapshot().byGate,
      nathuDead: mission.nathuDead, nathuMet: mission.double.deskDone,
    };
  }

  function refs(): StoryRefs {
    const { x, y, z } = player.position;
    const yaw = player.yaw;
    return {
      scene: ctx.scene, player, target: mission.target, unseen: unawares, deeds: deedsOf(mission, killedFromAbove, reportOf()),
      collision: ctx.collision, spaceAt: director.spaceAt, followView: currentView(ctx.camera),
      restorePlayer: () => player.teleport(x, y, z, yaw),
      cityDrawn: () => areHung(CITY),
    };
  }

  function sceneFor(id: CutsceneId): Scene {
    switch (id) {
      case 'prologue':
        player.teleport(PLAYER_SPAWN[0], 0, PLAYER_SPAWN[1], 0);
        return prologue(refs());
      case 'pigeon': return pigeonFlight(refs());
      case 'seal': return sealScene(refs());
      case 'kill': return killScene(refs());
      case 'ending': return ending(refs());
    }
  }

  function start(id: CutsceneId): void {
    queued = null;
    seen.push(id);
    thisRun.add(id);
    timeWarp.reset();
    director.play(sceneFor(id));
  }

  return {
    play: start,
    get playing() { return director.playing; },
    get shot() { return director.shot; },
    get framing() { return director.framing; },
    get cast() { return director.cast; },
    seen,
    update(dt: number): boolean {
      if (!enabled) return false;
      if (!director.playing) {
        const id = due();
        if (id) start(id);
      }
      if (!director.playing) return false;
      const speed = director.worldSpeed;
      director.update(dt);
      mission.ambient(dt * speed, director.playing !== null && WITH_THE_MARK.has(director.playing));
      return true;
    },
  };
}
