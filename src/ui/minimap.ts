// The mini-map: a round parchment dial, top right, in the HUD's manuscript style. The ground is pre-rendered
// once (minimapBase.ts); each redraw (throttled) turns it under the camera and paints the dynamic parts: the
// player's arrow, guards by state (archers as diamonds), and the objective markers the mission sets.
import type { GuardState } from '../ai/guardBrain';
import { BASE_SCALE, type BaseMap, renderBase } from './minimapBase';
import { boundsOf, type Footprint, mapAngle, pinToRim, toMap } from './minimapMath';
import { element, loadTheme } from './theme';

/** Dial size in CSS pixels and metres seen from the centre to the rim. */
const SIZE = 196;
const RADIUS_METRES = 44;
const PIXELS_PER_METRE = SIZE / 2 / RADIUS_METRES;
/** The map is repainted at most this often, s. */
const REDRAW_EVERY = 1 / 30;
const MARGIN = 12;

const PAPER = '#f2e6c9';
const PAPER_DEEP = '#d9c28a';
const INK = '#23160d';
const GOLD = '#c39a45';
const GOLD_BRIGHT = '#ecc970';
const VERMILION = '#b0371f';
const LAPIS = '#2a4a80';
const AMBER = '#e0a526';

export type MarkerKind = 'target' | 'safehouse' | 'objective' | 'cache';

/** An objective marker in world coordinates; the mission sets them with `Minimap.setMarkers`. */
export interface MapMarker {
  x: number;
  z: number;
  kind: MarkerKind;
}

export interface MapGuard {
  x: number;
  z: number;
  facing: number;
  state: GuardState;
  archer: boolean;
}

export interface MapFrame {
  /** Camera yaw (0 faces +Z): the map turns so this is up. */
  cameraYaw: number;
  player: { x: number; z: number; yaw: number };
  guards: readonly MapGuard[];
}

export class Minimap {
  private readonly root = element('div', 'kh-minimap kh-hud kh-hidden');
  private readonly canvas = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D | null;
  private readonly base: BaseMap;
  private readonly dial: HTMLCanvasElement;
  private markers: readonly MapMarker[] = [];
  private since = Infinity;
  private clock = 0;
  /** Redraws so far, for tests. */
  redraws = 0;

  constructor(footprints: readonly Footprint[]) {
    loadTheme();
    this.base = renderBase(footprints, boundsOf(footprints, MARGIN));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = this.canvas.height = Math.round(SIZE * dpr);
    this.canvas.style.width = this.canvas.style.height = `${SIZE}px`;
    this.g = this.canvas.getContext('2d');
    this.g?.scale(dpr, dpr);
    this.dial = paperDial();
    this.root.append(this.canvas);
    document.body.append(this.root);
  }

  setMarkers(markers: readonly MapMarker[]): void {
    this.markers = markers;
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle('kh-hidden', !visible);
  }

  /** Repaints when due (about 30 times a second); `frame` is only called then. */
  update(dt: number, frame: () => MapFrame): void {
    this.clock += dt;
    this.since += dt;
    if (this.since < REDRAW_EVERY || !this.g) return;
    this.since = 0;
    this.redraws++;
    this.draw(this.g, frame());
  }

  private draw(g: CanvasRenderingContext2D, f: MapFrame): void {
    const c = SIZE / 2;
    g.clearRect(0, 0, SIZE, SIZE);
    g.save();
    g.beginPath();
    g.arc(c, c, c - 3, 0, Math.PI * 2);
    g.clip();
    g.drawImage(this.dial, 0, 0, SIZE, SIZE);
    this.paintGround(g, f);
    for (const marker of this.markers) this.paintMarker(g, f, marker);
    for (const guard of f.guards) this.paintGuard(g, f, guard);
    paintPlayer(g, c, mapAngle(f.cameraYaw, f.player.yaw));
    g.restore();
    paintRim(g, f.cameraYaw);
  }

  /** Blits the pre-rendered ground, turned so the camera's forward is up and the player is at the centre. */
  private paintGround(g: CanvasRenderingContext2D, f: MapFrame): void {
    const { bounds, canvas } = this.base;
    const k = PIXELS_PER_METRE / BASE_SCALE;
    const s = Math.sin(f.cameraYaw);
    const co = Math.cos(f.cameraYaw);
    const ox = bounds.minX - f.player.x;
    const oz = bounds.minZ - f.player.z;
    const c = SIZE / 2;
    g.save();
    g.globalAlpha = 0.92;
    g.setTransform(
      ...scaled(g, [-co * k, -s * k, s * k, -co * k, c + (-co * ox + s * oz) * PIXELS_PER_METRE, c - (s * ox + co * oz) * PIXELS_PER_METRE]),
    );
    g.drawImage(canvas, 0, 0);
    g.restore();
  }

  private paintGuard(g: CanvasRenderingContext2D, f: MapFrame, guard: MapGuard): void {
    const c = SIZE / 2;
    const p = toMap(guard.x - f.player.x, guard.z - f.player.z, f.cameraYaw, PIXELS_PER_METRE);
    if (Math.hypot(p.x, p.y) > c - 6) return;
    const hunting = guard.state === 'alert';
    const colour = hunting ? VERMILION : guard.state === 'patrol' ? LAPIS : AMBER;
    const pulse = hunting ? 1 + 0.18 * Math.sin(this.clock * 9) : 1;
    g.save();
    g.translate(c + p.x, c + p.y);
    g.rotate(mapAngle(f.cameraYaw, guard.facing));
    g.fillStyle = colour;
    g.strokeStyle = PAPER;
    g.lineWidth = 1.6;
    g.beginPath();
    if (guard.archer) {
      const r = 5.8 * pulse;
      g.moveTo(0, -r); g.lineTo(r, 0); g.lineTo(0, r); g.lineTo(-r, 0);
      g.closePath();
    } else {
      g.arc(0, 0, 4.2 * pulse, 0, Math.PI * 2);
    }
    g.stroke();
    g.fill();
    g.strokeStyle = colour;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, -4);
    g.lineTo(0, -9);
    g.stroke();
    g.restore();
  }

  private paintMarker(g: CanvasRenderingContext2D, f: MapFrame, marker: MapMarker): void {
    const c = SIZE / 2;
    const p = toMap(marker.x - f.player.x, marker.z - f.player.z, f.cameraYaw, PIXELS_PER_METRE);
    const pinned = marker.kind !== 'cache';
    if (!pinned && Math.hypot(p.x, p.y) > c - 8) return;
    const at = pinned ? pinToRim(p.x, p.y, c - 12) : { ...p, outside: false };
    g.save();
    g.translate(c + at.x, c + at.y);
    if (marker.kind === 'cache') paintCache(g);
    else if (marker.kind === 'objective') paintDiamondRing(g, VERMILION);
    else paintStar(g, marker.kind === 'target' ? GOLD_BRIGHT : '#86a9e6', at.outside ? 0.75 : 1);
    g.restore();
  }
}

/** The parchment disc: a lit centre, darker rim, drawn once. */
function paperDial(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  const c = SIZE / 2;
  const wash = g.createRadialGradient(c * 0.85, c * 0.8, 4, c, c, c);
  wash.addColorStop(0, PAPER);
  wash.addColorStop(0.7, '#e6d3a3');
  wash.addColorStop(1, PAPER_DEEP);
  g.fillStyle = wash;
  g.fillRect(0, 0, SIZE, SIZE);
  // Faint range ring (about half the view) like a surveyor's guide.
  g.strokeStyle = 'rgba(35, 22, 13, 0.18)';
  g.setLineDash([3, 4]);
  g.beginPath();
  g.arc(c, c, c * 0.5, 0, Math.PI * 2);
  g.stroke();
  return canvas;
}

/** `[a, b, c, d, e, f]` for setTransform, premultiplied by the context's current device scale. */
function scaled(g: CanvasRenderingContext2D, m: [number, number, number, number, number, number]): [number, number, number, number, number, number] {
  const t = g.getTransform();
  return [m[0] * t.a, m[1] * t.a, m[2] * t.a, m[3] * t.a, m[4] * t.a, m[5] * t.a];
}

function paintPlayer(g: CanvasRenderingContext2D, c: number, angle: number): void {
  g.save();
  g.translate(c, c);
  g.rotate(angle);
  g.beginPath();
  g.moveTo(0, -10); g.lineTo(6.5, 7); g.lineTo(0, 3.2); g.lineTo(-6.5, 7);
  g.closePath();
  g.fillStyle = GOLD_BRIGHT;
  g.strokeStyle = INK;
  g.lineWidth = 2;
  g.lineJoin = 'round';
  g.stroke();
  g.fill();
  g.restore();
}

/** The gilded rim with the compass mark: a vermilion lozenge on the rim where north lies. */
function paintRim(g: CanvasRenderingContext2D, yaw: number): void {
  const c = SIZE / 2;
  g.save();
  g.lineWidth = 3;
  g.strokeStyle = GOLD;
  g.beginPath(); g.arc(c, c, c - 2, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 1.5;
  g.strokeStyle = INK;
  g.beginPath(); g.arc(c, c, c - 0.8, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(c, c, c - 4.6, 0, Math.PI * 2); g.stroke();
  const n = toMap(0, 1, yaw, c - 3);
  g.translate(c + n.x, c + n.y);
  g.rotate(Math.atan2(n.x, -n.y));
  g.fillStyle = VERMILION;
  g.strokeStyle = GOLD_BRIGHT;
  g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(0, -7); g.lineTo(6, 0); g.lineTo(0, 7); g.lineTo(-6, 0); g.closePath();
  g.fill(); g.stroke();
  g.fillStyle = PAPER;
  g.font = '700 9px "Cormorant SC", Georgia, serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.rotate(-Math.atan2(n.x, -n.y));
  g.fillText('N', 0, 0.5);
  g.restore();
}

function paintStar(g: CanvasRenderingContext2D, face: string, scale: number): void {
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const r = (i % 2 === 0 ? 9 : 4.6) * scale;
    const a = (i / 16) * Math.PI * 2;
    g[i === 0 ? 'moveTo' : 'lineTo'](Math.sin(a) * r, -Math.cos(a) * r);
  }
  g.closePath();
  g.fillStyle = face;
  g.strokeStyle = INK;
  g.lineWidth = 1.8;
  g.lineJoin = 'round';
  g.stroke();
  g.fill();
}

function paintDiamondRing(g: CanvasRenderingContext2D, colour: string): void {
  g.beginPath();
  g.moveTo(0, -8); g.lineTo(8, 0); g.lineTo(0, 8); g.lineTo(-8, 0);
  g.closePath();
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.stroke();
  g.strokeStyle = colour;
  g.lineWidth = 2;
  g.stroke();
}

/** A knife cache: a little hilted blade standing in a ring. */
function paintCache(g: CanvasRenderingContext2D): void {
  g.beginPath();
  g.arc(0, 0, 6.5, 0, Math.PI * 2);
  g.fillStyle = PAPER;
  g.strokeStyle = INK;
  g.lineWidth = 1.6;
  g.fill();
  g.stroke();
  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(0, -4.5); g.lineTo(1.8, 1); g.lineTo(-1.8, 1);
  g.closePath();
  g.fill();
  g.fillRect(-0.9, 1, 1.8, 3.2);
}
