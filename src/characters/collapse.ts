// The moment a dying man stops being an animation: a limp body takes over from the pose the blow found him in and
// falls the way he was struck, and whatever he held leaves his hand.
import { type Object3D, Vector3 } from 'three';
import { Dropped } from './dropped';
import type { GroundAt } from './motion/feet';
import { jointsOf, LimpBody, type Push, type SolidAt } from './motion/limp';
import { BLADE_IN_HAND, SPEAR_IN_HAND, TALWAR_IN_HAND } from './template';

/** The clip has him this long, s: a frame or two, for how his joints were moving when the blow fell. */
const TAKES_IT = 0.03;
/** A blow longer ago than this is not what is killing him, s. */
const RECENT = 0.4;
/** With no blow to go by he sinks backward. */
const SINKS = 0.5;
const IN_HAND = [TALWAR_IN_HAND, SPEAR_IN_HAND, BLADE_IN_HAND];

export class Collapse {
  private body: LimpBody | null = null;
  private dropped: Dropped[] = [];
  private dying = 0;
  private before: Map<string, Vector3> | null = null;
  private push: Push | null = null;
  private sinceBlow = Infinity;

  /** Him as he lies, once the clip has let him go. */
  get limp(): LimpBody | null { return this.body; }

  /** The blow he just took: `x`, `z` is the way it drives him (unit, world). */
  struck(push: Push): void {
    this.push = push;
    this.sinceBlow = 0;
  }

  /** On his feet again (a new game, another man's turn in this body). */
  over(): void {
    for (const weapon of this.dropped) weapon.restore();
    this.dropped = [];
    this.body = this.before = null;
    this.dying = 0;
  }

  /** Moves a limp body on; false while the animation still has him. */
  update(dt: number): boolean {
    this.sinceBlow += dt;
    this.body?.update(dt);
    for (const weapon of this.dropped) weapon.update(dt);
    return this.body !== null;
  }

  /** Call after each frame of a death clip, its pose on the skeleton. */
  watch(dt: number, root: Object3D, ground: GroundAt, solid: SolidAt): void {
    root.updateMatrixWorld(true);
    this.dying += dt;
    const now = jointsOf(root);
    if (this.before && this.dying >= TAKES_IT) {
      this.body = new LimpBody(root, this.before, dt, this.blow(root), ground, solid);
      const hand = now.get('hand_r')!.clone().sub(this.before.get('hand_r')!).divideScalar(dt);
      this.dropped = IN_HAND.map((name) => root.getObjectByName(name)).filter((prop) => prop?.visible)
        .map((prop) => new Dropped(prop!, hand, ground));
    }
    this.before = now;
  }

  private blow(root: Object3D): Push {
    if (this.push && this.sinceBlow < RECENT) return this.push;
    return { x: -Math.sin(root.rotation.y), z: -Math.cos(root.rotation.y), force: SINKS };
  }
}
