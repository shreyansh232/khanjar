// The story layer: decides when a cutscene plays (after Begin, when the pigeon goes up, on first sight of the mark, after the kill,
// on reaching the safehouse), freezes play while it runs and keeps the bazaar alive behind it.
// `?nocutscenes` in the URL turns every scene off.
import { Vector3, type Object3D } from 'three';
import { timeWarp } from '../combat/timeWarp';
import { events, type CutsceneId } from '../core/events';
import type { GameContext, Player } from '../core/types';
import type { KhanjarMission } from '../game/mission';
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
import { targetIntro } from './scripts/targetIntro';
import { Stage } from './stage';
import type { Scene } from './types';

/** The mark is "met" when this close, or in front of the camera with a clear line within `SIGHT_RANGE`. */
const NEAR_RANGE = 7;
const SIGHT_RANGE = 16;
/** Cosine of the half-angle of the camera's view that counts as "in view". */
const IN_VIEW_COS = Math.cos((28 * Math.PI) / 180);
const EYE = 1.6;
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
const WITH_THE_MARK: ReadonlySet<CutsceneId> = new Set(['target', 'kill']);

export function createStory(ctx: GameContext, player: Player, mission: KhanjarMission, fill: FillLight): Story {
  const enabled = !new URLSearchParams(window.location.search).has('nocutscenes');
  const director = new Director(ctx, new Stage(ctx, { arman: player.character, mark: mission.target.character }), new CutsceneOverlay(), fill);
  const seen: CutsceneId[] = [];
  /** Scenes that play once per attempt; cleared when the contract restarts. */
  let thisRun = new Set<CutsceneId>();
  let queued: CutsceneId | null = null;
  let killedFromAbove = false;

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
  });

  function due(): CutsceneId | null {
    if (queued) return queued;
    if (!seen.includes('pigeon') && mission.overlooked) return 'pigeon';
    if (!seen.includes('seal') && mission.state === 'stalk' && mission.hasPass && calm()) return 'seal';
    if (!seen.includes('target') && mission.state === 'stalk' && markInView()) return 'target';
    if (!thisRun.has('ending') && mission.state === 'escape' && onSafehouseRoof(player.position)) return 'ending';
    return null;
  }

  /** Nobody is fighting him or hunting him: a moment a scene may take. */
  function calm(): boolean {
    return !mission.combat.inFight && !mission.guards.some((g) => g.state === 'alert');
  }

  /** First proper look at Rai Mukund: calm street, near him or facing him with nothing between. */
  function markInView(): boolean {
    const { target } = mission;
    if (!target.present || !target.alive || target.fleeing || player.mode !== 'ground' || !calm()) return false;
    const to = target.position.clone().sub(player.position);
    const distance = Math.hypot(to.x, to.z);
    if (distance > SIGHT_RANGE) return false;
    const eye = player.position.clone().setY(player.position.y + EYE);
    if (!ctx.collision.lineOfSight(eye, target.position.clone().setY(target.position.y + EYE))) return false;
    if (distance <= NEAR_RANGE) return true;
    const look = ctx.camera.getWorldDirection(new Vector3()).setY(0).normalize();
    return look.dot(to.setY(0).normalize()) >= IN_VIEW_COS;
  }

  function refs(): StoryRefs {
    const { x, y, z } = player.position;
    const yaw = player.yaw;
    return {
      scene: ctx.scene, player, target: mission.target, unseen: killedFromAbove, deeds: deedsOf(mission, killedFromAbove),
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
      case 'target': return targetIntro(refs());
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
