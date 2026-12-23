// Where the sun stands. Everything lit by it (shadow maps, haze glow, light shafts, the baked bounce light) reads this.
import { Vector3 } from 'three';

/** Unit vector toward the sun: late afternoon, behind anyone walking from the bazaar to the fort. */
export const SUN_DIRECTION = new Vector3(0.62, 0.46, -0.5).normalize();
