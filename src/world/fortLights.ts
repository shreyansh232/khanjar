// Warm lamplight in the fort and the city. Real point lights are costly on every pixel, so a handful of them are
// parked on whichever lamps (the pieces drawn in the 'glow' material) are nearest the camera, each frame.
import { Color, PointLight, Vector3, type PerspectiveCamera, type Scene } from 'three';
import { agraKit } from './agra/registry';
import { fortKit } from './fortModel';

const COUNT = 4;
const REACH = 24;
const MERGE = 2.5;
/** An oil lamp's pool of light: it falls off with the square of distance and is gone by LAMP_RANGE metres. */
const LAMP_CANDELA = 11;
const LAMP_RANGE = 10;
const WARM = 0xffb06a;

/** Distinct lamp positions: glow pieces closer than MERGE metres count as one lamp. */
export interface Lamp {
  readonly at: Vector3;
  readonly color: Color;
}

/** Lamps that burn for one scene only. */
const hung: Lamp[] = [];

/** Hangs lamps for a scene; the function returned takes them down again. */
export function hangLamps(places: readonly Vector3[]): () => void {
  hung.push(...places.map((at) => ({ at, color: new Color(WARM) })));
  return () => { hung.length = 0; };
}

export function lampPositions(): Lamp[] {
  const lamps: Lamp[] = [];
  for (const p of [...fortKit().pieces, ...agraKit().pieces]) {
    if (p.mat !== 'glow') continue;
    const [x0, y0, z0, x1, y1, z1] = p.box;
    const at = new Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    if (!lamps.some((l) => l.at.distanceTo(at) < MERGE)) lamps.push({ at, color: p.color.r > 0.99 && p.color.g > 0.99 && p.color.b > 0.99 ? new Color(WARM) : p.color.clone() });
  }
  return lamps;
}

export function addFortLights(scene: Scene): void {
  const lamps = lampPositions();
  const lights = Array.from({ length: COUNT }, () => {
    const light = new PointLight(WARM, 0, LAMP_RANGE, 2);
    scene.add(light);
    return light;
  });
  const previous = scene.onBeforeRender;
  scene.onBeforeRender = (renderer, s, camera, ...rest) => {
    previous.call(scene, renderer, s, camera, ...rest);
    assign(lights, lamps, (camera as PerspectiveCamera).position);
  };
}

/** Burning oil wavers: a little, and each lamp in its own time. */
function flicker(at: Vector3): number {
  const t = performance.now() / 1000 + at.x * 3.1 + at.z * 1.7;
  return 0.93 + 0.05 * Math.sin(t * 9.1) * Math.sin(t * 5.3) + 0.02 * Math.sin(t * 23);
}

function assign(lights: PointLight[], lamps: Lamp[], eye: Vector3): void {
  const near = [...lamps, ...hung]
    .map((lamp) => ({ ...lamp, d: lamp.at.distanceTo(eye) }))
    .filter((l) => l.d < REACH)
    .sort((a, b) => a.d - b.d)
    .slice(0, COUNT);
  lights.forEach((light, i) => {
    const lamp = near[i];
    light.intensity = lamp ? LAMP_CANDELA * Math.min(1, 2 * (1 - lamp.d / REACH)) * flicker(lamp.at) : 0;
    if (lamp) {
      light.position.copy(lamp.at);
      light.color.copy(lamp.color);
    }
  });
}
