// Everything the contract shows over the picture, drawn from what is true this frame: the HUD's card and meters, the
// markers in the world and the mini-map. It decides what is worth showing; the drawing is in src/ui.
import { Vector3 } from 'three';
import type { Guard } from '../ai/guards';
import type { TargetView } from '../ai/target';
import { huntTrail } from '../ai/trail';
import type { CombatView } from '../combat/director';
import type { GameContext, MissionState, Player } from '../core/types';
import { Hud } from '../ui/hud';
import type { LostModel } from '../ui/lostMeter';
import { type GuardMarkerModel, Markers } from '../ui/markers';
import { type MapFrame, type MapMarker, Minimap } from '../ui/minimap';
import { footprintsOf } from '../ui/minimapMath';
import type { Step } from './objectives';
import type { LoadCard } from './portering';
import { KNIFE_CACHES } from './outposts';
import type { Place } from './places';
import { isLive } from './rules';

/** Rings show for guards this near the camera and in view; they refresh this often (s). */
const RING_RANGE = 40;
const RING_REFRESH = 0.1;
/** Two marks nearer each other than this are one place, m. */
const SAME_SPOT = 0.5;
/** A guard whose suspicion is above this gets an edge pointer when off-screen. */
const WATCHER_MIN = 0.05;

/** Something worth marking: on the map always, in the world from near by, or from anywhere if it is `far`. */
export interface Mark { readonly id: string; readonly at: Place; readonly label: string; readonly far?: boolean }

export interface OverlayModel {
  readonly state: MissionState;
  readonly objective: string;
  /** Where to look for it, or null. */
  readonly goal: Step['goal'];
  /** Others than guards whose doubt is drawn like a guard's. */
  readonly doubters: readonly GuardMarkerModel[];
  readonly showMark: boolean;
  readonly marks: readonly Mark[];
  readonly detection: number;
  readonly blended: boolean;
  readonly creeping: boolean;
  readonly restricted: boolean;
  readonly strikeReady: boolean;
  readonly action: string | null;
  readonly notes: readonly string[];
  /** What he is under a load, or null. */
  readonly load: LoadCard | null;
  /** How near he is to having lost the hunt, while there is one. */
  readonly lost: LostModel | null;
}

export class Overlay {
  readonly minimap: Minimap;
  private readonly hud = new Hud();
  private readonly markers = new Markers();
  private readonly caches: MapMarker[] = KNIFE_CACHES.map(([x, , z]) => ({ x, z, kind: 'cache' }));
  private readonly mapTarget: MapMarker = { x: 0, z: 0, kind: 'target' };
  private readonly look = new Vector3();
  private readonly headPoint = new Vector3();
  private mapKey = '';
  private ringClock = 0;
  private ringGuards: readonly Guard[] = [];

  constructor(
    private readonly ctx: GameContext, private readonly player: Player, private readonly guards: readonly Guard[],
    private readonly target: Pick<TargetView, 'position' | 'alive'>, private readonly combat: CombatView,
  ) {
    this.minimap = new Minimap(footprintsOf(ctx.collision.colliders));
  }

  toast(text: string): void {
    this.hud.toast(text);
  }

  update(realDt: number, m: OverlayModel): void {
    const live = isLive(m.state);
    const mark = m.showMark && this.target.alive;
    this.hud.update({
      state: m.state, objective: m.objective, detection: m.detection, hunted: this.guards.some((g) => g.state === 'alert'),
      // A porter is a porter: neither blended nor on forbidden ground besides.
      blended: m.blended && !m.load, strikeReady: m.strikeReady, combat: this.combat, restricted: live && m.restricted && !m.load?.porter, action: m.action, notes: m.notes,
      load: live ? m.load : null, lost: live ? m.lost : null,
      creeping: m.creeping,
      pad: this.ctx.input.usingPad,
    });
    const goal = live ? m.goal : null;
    // Where the step points, its mark is the only one.
    const marks = goal ? m.marks.filter(({ at }) => Math.hypot(at.x - goal.at.x, at.z - goal.at.z) > SAME_SPOT) : m.marks;
    this.markers.update({
      camera: this.ctx.camera,
      viewer: this.player.position,
      target: live && mark ? this.target.position : null,
      safehouse: goal ? new Vector3(goal.at.x, goal.at.y + 0.5, goal.at.z) : null,
      safehouseLabel: goal?.label,
      guards: live ? [...this.visibleGuards(realDt), ...m.doubters] : [],
      watcher: live ? this.watcher(m.doubters) : null,
      shooters: live ? this.guards.filter((g) => g.alive && g.drawing).map((g) => g.position) : [],
      lastSeen: live ? huntTrail(this.guards.map((g) => g.trail)) : null,
      points: marks.map(({ at, label, far }) => ({ position: new Vector3(at.x, at.y, at.z), label, far })),
    });
    this.updateMinimap(realDt, live, mark, goal?.at ?? null, marks);
  }

  /** Guards worth a ring: near the camera and in plain view (checked ten times a second, not every frame). */
  private visibleGuards(realDt: number): readonly Guard[] {
    this.ringClock -= realDt;
    if (this.ringClock > 0) return this.ringGuards;
    this.ringClock = RING_REFRESH;
    const cam = this.ctx.camera.position;
    this.ringGuards = this.guards.filter((g) => {
      if (!g.alive || g.engaged || cam.distanceTo(g.position) > RING_RANGE) return false;
      return this.ctx.collision.lineOfSight(cam, this.headPoint.copy(g.position).setY(g.position.y + 1.7));
    });
    return this.ringGuards;
  }

  /** Whoever is building suspicion hardest, so the HUD can point at the source. */
  private watcher(doubters: readonly GuardMarkerModel[]): { position: Vector3; detection: number } | null {
    let best: { position: Vector3; detection: number } | null = null;
    for (const g of this.guards) if (g.alive && g.detection > (best?.detection ?? WATCHER_MIN)) best = g;
    for (const d of doubters) if (d.detection > (best?.detection ?? WATCHER_MIN)) best = d;
    return best ? { position: best.position, detection: best.detection } : null;
  }

  /** The dial shows while the contract is live; it follows the camera, the mark and the objectives. */
  private updateMinimap(realDt: number, live: boolean, mark: boolean, goal: Place | null, marks: readonly Mark[]): void {
    this.minimap.setVisible(live);
    if (!live) return;
    // Rounded: a goal that walks moves its dot a metre at a time.
    const key = `${mark}|${goal && Math.round(goal.x)},${goal && Math.round(goal.z)}|${marks.map((f) => `${f.id}${Math.round(f.at.x)},${Math.round(f.at.z)}`).join(' ')}`;
    if (this.mapKey !== key) {
      this.mapKey = key;
      this.minimap.setMarkers([
        ...(mark ? [this.mapTarget] : []), ...(goal ? [{ x: goal.x, z: goal.z, kind: 'safehouse' as const }] : []),
        ...marks.map((f) => ({ x: f.at.x, z: f.at.z, kind: 'objective' as const })), ...this.caches,
      ]);
    }
    this.mapTarget.x = this.target.position.x;
    this.mapTarget.z = this.target.position.z;
    this.minimap.update(realDt, this.mapFrame);
  }

  private readonly mapFrame = (): MapFrame => {
    this.ctx.camera.getWorldDirection(this.look);
    const { position, yaw } = this.player;
    return {
      cameraYaw: Math.atan2(this.look.x, this.look.z),
      player: { x: position.x, z: position.z, yaw },
      guards: this.guards.filter((g) => g.alive).map((g) => ({
        x: g.position.x, z: g.position.z, facing: g.facing, state: g.state, archer: g.archetype === 'archer',
      })),
    };
  };
}
