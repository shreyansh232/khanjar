// Screen-space markers pinned to world positions: the mark, the safehouse, and
// awareness rings over guards who have noticed the player.
import { Vector3, type PerspectiveCamera } from 'three';
import type { GuardState } from '../ai/guardBrain';
import { distanceScale, hintStrength, overlapping, toScreen, trailStrength } from './project';
import { element } from './theme';

/** Keeps edge-pinned markers and their labels fully on screen. */
const EDGE_MARGIN = 84;
/** Edge-pinned markers stay below the objective card and gaze meter along the top. */
const PINNED_TOP = 150;
const HEAD_HEIGHT = 2.3;
/** The mini-map's corner: pinned markers stay below it (top right, px from the edges). */
const MAP_CORNER = { width: 240, height: 250 };
/** Labels hide inside this box around the hero (screen centre), px: they would sit on his head. */
const HERO_BOX = { halfWidth: 170, top: 0.22, bottom: 0.88 };

export interface GuardMarkerModel {
  position: Vector3;
  state: GuardState;
  detection: number;
  /** About to look round: shown as an opening eye, before there is any doubt to fill a ring. */
  wary?: boolean;
}

export interface MarkerModel {
  camera: PerspectiveCamera;
  /** Where the player stands: opportunities are marked only near him. */
  viewer: Vector3;
  /** Where the mark stands, or null when he should not be shown. */
  target: Vector3 | null;
  /** Where the contract goes next (after the kill, the safehouse roof), or null. */
  safehouse: Vector3 | null;
  /** What to call it when it is some other place to go ("Safehouse" when absent). */
  safehouseLabel?: string;
  guards: readonly GuardMarkerModel[];
  /** Discovered opportunities (a key to lift, a door to unlock): a vermilion diamond with a label, when close, or from anywhere if `far`. */
  points?: readonly { position: Vector3; label: string; far?: boolean }[];
  /** The guard whose suspicion is highest (> 0), shown at the screen edge when off-screen so its direction reads. */
  watcher?: { position: Vector3; detection: number } | null;
  /** Where the hunters believe the player is, while none of them can see him. */
  lastSeen?: { x: number; y?: number; z: number } | null;
  /** Archers drawing a bow at the player: each is flagged on screen (at the edge when out of frame) for the draw. */
  shooters?: readonly Vector3[];
}

class Marker {
  readonly el: HTMLElement;
  /** Where its label sits on screen this frame, or null when no label shows. */
  labelAt: { x: number; y: number } | null = null;
  private readonly label: HTMLElement | null;

  constructor(parent: HTMLElement, className: string, inner: string, label?: string) {
    this.el = element('div', `kh-marker kh-hidden ${className}`, inner); // until it has a place
    this.label = label === undefined ? null : element('div', 'kh-marker-label', label);
    if (this.label) this.el.append(this.label);
    parent.append(this.el);
  }

  /** Positions the marker at `world`, or hides it when `world` is null. */
  place(camera: PerspectiveCamera, world: Vector3 | null, clampToEdge: boolean, labelText?: string): void {
    this.labelAt = null;
    this.el.classList.toggle('kh-hidden', world === null);
    if (!world) return;
    const distance = camera.position.distanceTo(world);
    const p = toScreen(world.clone().project(camera), window.innerWidth, window.innerHeight, EDGE_MARGIN);
    if (!p.onScreen && !clampToEdge) {
      this.el.classList.add('kh-hidden');
      return;
    }
    this.el.classList.toggle('kh-offscreen', !p.onScreen);
    if (!p.onScreen) p.y = Math.max(p.y, PINNED_TOP);
    if (!p.onScreen && p.x > window.innerWidth - MAP_CORNER.width && p.y < MAP_CORNER.height) p.y = MAP_CORNER.height;
    const hero = Math.abs(p.x - window.innerWidth / 2) < HERO_BOX.halfWidth
      && p.y > window.innerHeight * HERO_BOX.top && p.y < window.innerHeight * HERO_BOX.bottom;
    const crowded = hero || inHudCorner(p.x, p.y);
    this.label?.classList.toggle('kh-hidden', crowded);
    if (this.label && !crowded) this.labelAt = { x: p.x, y: p.y };
    this.el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
    // Pinned markers point outward from the screen centre toward their target; on-screen ones point down at it.
    const angle = p.onScreen ? Math.PI : Math.atan2(p.x - window.innerWidth / 2, -(p.y - window.innerHeight / 2));
    this.el.style.setProperty('--angle', `${angle.toFixed(3)}rad`);
    this.el.style.setProperty('--s', distanceScale(distance).toFixed(3));
    if (this.label && labelText) this.label.textContent = `${labelText} · ${Math.round(distance)} m`;
  }

  dropLabel(): void {
    this.labelAt = null;
    this.label?.classList.add('kh-hidden');
  }
}

export class Markers {
  private readonly root = element('div', 'kh-layer kh-markers');
  private readonly target: Marker;
  private readonly safehouse: Marker;
  private readonly guards: Marker[] = [];
  private readonly points: Marker[] = [];
  private readonly watcher: Marker;
  private readonly lastSeen: Marker;
  private readonly shooters: Marker[] = [];

  constructor() {
    this.target = new Marker(this.root, 'kh-target', '<div class="kh-star"></div>', '');
    this.safehouse = new Marker(this.root, 'kh-safehouse', '<div class="kh-star"></div>', '');
    this.watcher = new Marker(this.root, 'kh-watcher', '<div class="kh-eye"></div>', '');
    this.lastSeen = new Marker(this.root, 'kh-lastseen', '<div class="kh-footprints"><i></i><i></i></div>', '');
    document.body.append(this.root);
  }

  update(m: MarkerModel): void {
    m.camera.updateMatrixWorld(); // otherwise drawing does it, and every marker would trail a turning view by a frame
    this.target.place(m.camera, overHead(m.target), true, 'Rai Mukund');
    this.safehouse.place(m.camera, m.safehouse, true, m.safehouseLabel ?? 'Safehouse');
    m.guards.forEach((guard, i) => this.placeGuard(m.camera, guard, i));
    // Unused pool entries must be hidden, or they stay where the last guard left them.
    for (let i = m.guards.length; i < this.guards.length; i++) this.guards[i].place(m.camera, null, false);
    this.placeWatcher(m);
    this.placeLastSeen(m);
    const shooters = m.shooters ?? [];
    shooters.forEach((p, i) => {
      const marker = (this.shooters[i] ??= new Marker(this.root, 'kh-shooter', '<div class="kh-bowmark"></div>', ''));
      marker.place(m.camera, p.clone().setY(p.y + 1.5), true);
    });
    for (let i = shooters.length; i < this.shooters.length; i++) this.shooters[i].place(m.camera, null, false);
    this.placePoints(m);
    this.declutter();
  }

  private placeLastSeen(m: MarkerModel): void {
    const at = m.lastSeen ? new Vector3(m.lastSeen.x, m.lastSeen.y ?? 0, m.lastSeen.z) : null;
    const strength = at ? trailStrength(m.viewer, at) : 0;
    this.lastSeen.place(m.camera, at && strength > 0 ? at.setY(at.y + 1) : null, true, 'Last seen');
    this.lastSeen.el.style.opacity = strength.toFixed(2);
  }

  /** Opportunities close by, nearest first, fading out towards the limit. */
  private placePoints(m: MarkerModel): void {
    const near = (m.points ?? []).map((p) => ({ ...p, strength: p.far ? 1 : hintStrength(m.viewer, p.position) }))
      .filter((p) => p.strength > 0)
      .sort((a, b) => a.position.distanceToSquared(m.viewer) - b.position.distanceToSquared(m.viewer));
    near.forEach((p, i) => {
      const marker = (this.points[i] ??= new Marker(this.root, 'kh-opportunity', '<div class="kh-diamond"></div>', ''));
      marker.place(m.camera, overHead(p.position), false, p.label);
      marker.el.style.opacity = p.strength.toFixed(2);
    });
    for (let i = near.length; i < this.points.length; i++) this.points[i].place(m.camera, null, false);
  }

  /** No label lies over another: the mark's and the safehouse's come first, then the nearest opportunity's. */
  private declutter(): void {
    const labelled = [this.target, this.safehouse, this.lastSeen, ...this.points].filter((marker) => marker.labelAt !== null);
    const over = overlapping(labelled.map((marker) => marker.labelAt as { x: number; y: number }));
    labelled.forEach((marker, i) => { if (over[i]) marker.dropLabel(); });
  }

  /** An edge pointer toward the guard who is building suspicion, so its source is always readable. */
  private placeWatcher(m: MarkerModel): void {
    const w = m.watcher;
    const visible = w ? w.position.clone().project(m.camera) : null;
    const onScreen = visible !== null && visible.z < 1 && Math.abs(visible.x) < 0.92 && Math.abs(visible.y) < 0.92;
    this.watcher.place(m.camera, w && !onScreen ? w.position.clone().setY(w.position.y + 1.2) : null, true);
    this.watcher.el.style.setProperty('--fill', w ? w.detection.toFixed(3) : '0');
  }

  private placeGuard(camera: PerspectiveCamera, guard: GuardMarkerModel, i: number): void {
    const marker = (this.guards[i] ??= new Marker(this.root, 'kh-guard', '<div class="kh-ring"></div>'));
    const noticed = guard.wary || guard.state !== 'patrol' || guard.detection > 0.05;
    marker.place(camera, noticed ? overHead(guard.position) : null, false);
    marker.el.dataset.state = guard.state;
    marker.el.classList.toggle('kh-wary', !!guard.wary && guard.detection <= 0.05);
    marker.el.style.setProperty('--fill', guard.state === 'alert' ? '1' : guard.detection.toFixed(3));
  }
}

/** The bottom-left health block and the minimap rim: labels would collide with them. */
function inHudCorner(x: number, y: number): boolean {
  const w = window.innerWidth;
  const h = window.innerHeight;
  return (x < 340 && y > h - 190) || (x > w - 270 && y < 270);
}

function overHead(feet: Vector3 | null): Vector3 | null {
  return feet ? feet.clone().setY(feet.y + HEAD_HEIGHT) : null;
}
