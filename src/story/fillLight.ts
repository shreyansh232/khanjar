// A soft light held beside the lens so a face can be read in a dark room or against the evening sky, as a film crew
// would carry one. Always in the scene (at nothing) because adding a light later would recompile every material.
import { PointLight, Vector3, type Camera, type Object3D } from 'three';

const WARM = 0xffdcb0;
const STRENGTH = 2.4;
/** How much stronger it burns on a face with all its light behind it. */
const AGAINST_LIGHT = 9;
/** By day it falls away before it reaches the walls, m; a lantern lights whoever else is by. */
const DAY = { strength: 1, reach: 3.2 };
const LANTERN = { strength: 1.7, reach: 7 };
/** From the face toward the lens, then up and to one side, m. */
const TOWARD_LENS = 0.85;
const LIFT = 0.35;
const ASIDE = 0.5;

export class FillLight {
  private readonly lamp = new PointLight(WARM, 0, DAY.reach, 1.6);

  /** At night the lamp is a lantern. */
  night = false;

  constructor(scene: Object3D) {
    scene.add(this.lamp);
  }

  /** Lights `face` from beside the lens, the harder the more it is in `shade` (0..1), or goes out. */
  light(camera: Camera, face: Vector3 | null, shade = 0): void {
    const { strength, reach } = this.night ? LANTERN : DAY;
    this.lamp.distance = reach;
    this.lamp.intensity = face ? (STRENGTH + AGAINST_LIGHT * (this.night ? 0.3 : shade)) * strength : 0;
    if (!face) return;
    const toLens = new Vector3().subVectors(camera.position, face).normalize();
    const aside = new Vector3(-toLens.z, 0, toLens.x);
    this.lamp.position.copy(face).addScaledVector(toLens, TOWARD_LENS).addScaledVector(aside, ASIDE);
    this.lamp.position.y += LIFT;
  }
}
