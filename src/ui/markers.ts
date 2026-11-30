// Screen-space markers pinned to world positions: the mark, the safehouse, and
// awareness rings over guards who have noticed the player.
import { Vector3, type PerspectiveCamera } from 'three';
import type { GuardState } from '../ai/guardBrain';
import { distanceScale, toScreen } from './project';
import { element, loadTheme } from './theme';

/** Keeps edge-pinned markers and their labels fully on screen. */
const EDGE_MARGIN = 84;
/** Edge-pinned markers stay below the objective card and gaze meter along the top. */
const PINNED_TOP = 150;
const HEAD_HEIGHT = 2.3;

export interface GuardMarkerModel {
  position: Vector3;
  state: GuardState;
  detection: number;
}

export interface MarkerModel {
  camera: PerspectiveCamera;
  /** Where the mark stands, or null when he should not be shown. */
  target: Vector3 | null;
  /** Safehouse roof centre, or null before the kill. */
  safehouse: Vector3 | null;
  guards: readonly GuardMarkerModel[];
  /** Discovered opportunities (a key to lift, a door to unlock): a vermilion diamond with a label. */
  points?: readonly { position: Vector3; label: string }[];
}

class Marker {
  readonly el: HTMLElement;
  private readonly label: HTMLElement | null;

  constructor(parent: HTMLElement, className: string, inner: string, label?: string) {
    this.el = element('div', `kh-marker ${className}`, inner);
    this.label = label === undefined ? null : element('div', 'kh-marker-label', label);
    if (this.label) this.el.append(this.label);
    parent.append(this.el);
  }

  /** Positions the marker at `world`, or hides it when `world` is null. */
  place(camera: PerspectiveCamera, world: Vector3 | null, clampToEdge: boolean, labelText?: string): void {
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
    this.el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
    this.el.style.setProperty('--s', distanceScale(distance).toFixed(3));
    if (this.label && labelText) this.label.textContent = `${labelText} · ${Math.round(distance)} m`;
  }
}

export class Markers {
  private readonly root = element('div', 'kh-layer kh-markers');
  private readonly target: Marker;
  private readonly safehouse: Marker;
  private readonly guards: Marker[] = [];
  private readonly points: Marker[] = [];

  constructor() {
    loadTheme();
    this.target = new Marker(this.root, 'kh-target', '<div class="kh-star"></div>', '');
    this.safehouse = new Marker(this.root, 'kh-safehouse', '<div class="kh-star"></div>', '');
    document.body.append(this.root);
  }

  update(m: MarkerModel): void {
    this.target.place(m.camera, overHead(m.target), true, 'Rai Mukund');
    this.safehouse.place(m.camera, m.safehouse, true, 'Safehouse');
    m.guards.forEach((guard, i) => this.placeGuard(m.camera, guard, i));
    const points = m.points ?? [];
    points.forEach((p, i) => {
      const marker = (this.points[i] ??= new Marker(this.root, 'kh-opportunity', '<div class="kh-diamond"></div>', ''));
      marker.place(m.camera, overHead(p.position), false, p.label);
    });
    for (let i = points.length; i < this.points.length; i++) this.points[i].place(m.camera, null, false);
  }

  private placeGuard(camera: PerspectiveCamera, guard: GuardMarkerModel, i: number): void {
    const marker = (this.guards[i] ??= new Marker(this.root, 'kh-guard', '<div class="kh-ring"></div>'));
    const noticed = guard.state !== 'patrol' || guard.detection > 0.05;
    marker.place(camera, noticed ? overHead(guard.position) : null, false);
    marker.el.dataset.state = guard.state;
    marker.el.style.setProperty('--fill', guard.state === 'alert' ? '1' : guard.detection.toFixed(3));
  }
}

function overHead(feet: Vector3 | null): Vector3 | null {
  return feet ? feet.clone().setY(feet.y + HEAD_HEIGHT) : null;
}
