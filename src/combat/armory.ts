// Which weapon a character shows where: blades swap between sash or hip and the hand, and a spear is let fall when
// the sword comes out, by toggling the named props built in characters/template.ts. Runs after animation each frame, so it has the last word
// over the khanjar the stab clip shows on its own.
import { Euler, Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { SHEATHED_HILT } from '../characters/props';
import { BLADE_IN_HAND, BLADE_IN_SASH, SPEAR_IN_HAND, SPEAR_SET_DOWN, TALWAR_AT_HIP, TALWAR_IN_HAND } from '../characters/template';

/** What is in the right hand: nothing drawn (khanjar in the sash), the khanjar, the talwar or a spear. */
export type Grip = 'none' | 'khanjar' | 'talwar' | 'spear';

/** How a dropped spear goes over: it leans from the hand to the ground in this long (ms), and lies this far aside (m). */
const FALL_MS = 420;
const ASIDE = 0.55;
const SHAFT_RADIUS = 0.02;
const GRIP_HEIGHT = 1.0;

const place = new Matrix4();
const at = new Vector3();
const turn = new Quaternion();
const tip = new Euler(0, 0, 0, 'YXZ');
const ONE = new Vector3(1, 1, 1);

export class Armory {
  private readonly props: Partial<Record<string, Object3D>> = {};
  private grip: Grip = 'none';
  /** Where he stood and faced when he let the spear go, and when. */
  private letGo: { x: number; y: number; z: number; facing: number; time: number } | null = null;

  constructor(private readonly root: Object3D) {
    for (const name of [BLADE_IN_HAND, BLADE_IN_SASH, SPEAR_IN_HAND, SPEAR_SET_DOWN, TALWAR_IN_HAND]) {
      this.props[name] = root.getObjectByName(name);
    }
    this.props[SHEATHED_HILT] = root.getObjectByName(TALWAR_AT_HIP)?.getObjectByName(SHEATHED_HILT);
  }

  show(grip: Grip): void {
    this.toggle(BLADE_IN_HAND, grip === 'khanjar');
    this.toggle(BLADE_IN_SASH, grip !== 'khanjar');
    this.toggle(TALWAR_IN_HAND, grip === 'talwar');
    this.toggle(SHEATHED_HILT, grip !== 'talwar');
    this.toggle(SPEAR_IN_HAND, grip === 'spear');
    this.layDown(grip);
  }

  /** A guard changing to his sword lets the spear fall beside him; it stays there, wherever he goes, till he takes it up. */
  private layDown(grip: Grip): void {
    const spear = this.props[SPEAR_SET_DOWN];
    if (!spear) return;
    const { root } = this;
    if (this.grip === 'spear' && grip !== 'spear') {
      const { x, y, z } = root.position;
      this.letGo = { x, y, z, facing: root.rotation.y, time: performance.now() };
    } else if (grip === 'spear') this.letGo = null;
    this.grip = grip;
    spear.visible = this.letGo !== null;
    if (!this.letGo) return;
    const { x, y, z, facing, time } = this.letGo;
    const fallen = Math.min(1, (performance.now() - time) / FALL_MS) ** 2;
    const side = ASIDE * (0.4 + 0.6 * fallen);
    at.set(x - Math.cos(facing) * side, y + SHAFT_RADIUS + GRIP_HEIGHT * (1 - fallen), z + Math.sin(facing) * side);
    turn.setFromEuler(tip.set((Math.PI / 2) * fallen, facing + 0.35, 0));
    root.updateMatrix();
    spear.matrix.copy(root.matrix).invert().multiply(place.compose(at, turn, ONE));
  }

  private toggle(name: string, visible: boolean): void {
    const prop = this.props[name];
    if (prop) prop.visible = visible;
  }
}
