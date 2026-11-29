// Which weapon a character shows where: blades swap between sash/hip/back and the hand by toggling the
// named props built in characters/template.ts. Runs after animation each frame, so it has the last word
// over the khanjar the stab clip shows on its own.
import type { Object3D } from 'three';
import { SHEATHED_HILT } from '../characters/props';
import { BLADE_IN_HAND, BLADE_IN_SASH, SPEAR_IN_HAND, SPEAR_ON_BACK, TALWAR_AT_HIP, TALWAR_IN_HAND } from '../characters/template';

/** What is in the right hand: nothing drawn (khanjar in the sash), the khanjar, the talwar or a spear. */
export type Grip = 'none' | 'khanjar' | 'talwar' | 'spear';

export class Armory {
  private readonly props: Partial<Record<string, Object3D>> = {};

  constructor(root: Object3D) {
    for (const name of [BLADE_IN_HAND, BLADE_IN_SASH, SPEAR_IN_HAND, SPEAR_ON_BACK, TALWAR_IN_HAND]) {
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
    this.toggle(SPEAR_ON_BACK, grip !== 'spear');
  }

  private toggle(name: string, visible: boolean): void {
    const prop = this.props[name];
    if (prop) prop.visible = visible;
  }
}
