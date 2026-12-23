// Names held against places in the picture: a small ring on the thing itself, a thin line up from it, and what it is
// called. They follow the place as the camera moves and fade in and out.
import { Vector3, type PerspectiveCamera } from 'three';
import { element } from '../ui/theme';
import type { Vec3 } from './keyframes';

/** Shown between these seconds of the shot. */
export interface Pin { readonly from: number; readonly to: number; readonly at: Vec3; readonly text: string }

const FADE = 0.35;
/** Off the picture, or under the letterbox bars: not shown. */
const EDGE = { x: 0.96, y: 0.74 };

export class PinView {
  readonly root = element('div', 'kh-pins');
  private readonly made = new Map<Pin, HTMLElement>();
  private readonly point = new Vector3();

  show(pins: readonly Pin[], local: number, camera: PerspectiveCamera): void {
    if (!pins.length && !this.made.size) return;
    camera.updateMatrixWorld();
    for (const pin of pins) {
      const near = Math.min(1, (local - pin.from) / FADE, (pin.to - local) / FADE);
      const { x, y, z } = this.point.set(...pin.at).project(camera);
      const shown = near > 0 && z < 1 && Math.abs(x) < EDGE.x && Math.abs(y) < EDGE.y;
      if (!shown && !this.made.has(pin)) continue;
      const el = this.of(pin);
      el.style.opacity = shown ? near.toFixed(2) : '0';
      el.style.transform = `translate(${((x + 1) * 50).toFixed(2)}vw, ${((1 - y) * 50).toFixed(2)}vh)`;
    }
  }

  clear(): void {
    this.root.replaceChildren();
    this.made.clear();
  }

  private of(pin: Pin): HTMLElement {
    const made = this.made.get(pin);
    if (made) return made;
    const el = element('div', 'kh-pin');
    el.append(element('span', '', pin.text));
    this.made.set(pin, el);
    this.root.append(el);
    return el;
  }
}
