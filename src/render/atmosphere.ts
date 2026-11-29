// Golden-hour light over Agra: a low western sun, physically based sky, cool sky
// fill and warm dusty haze. The renderer later bakes the sky into an environment map.
import { Color, DirectionalLight, FogExp2, HemisphereLight, Vector3, type Scene } from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

/** World +X is west, +Z is north. Sun sits low in the west-north-west. */
export const SUN_DIRECTION = new Vector3(0.86, 0.2, 0.4).normalize();
export const SUN_NAME = 'sun';
export const SKY_NAME = 'sky';
/** Colour of the haze near the horizon; distant geometry fades into it. */
export const HAZE_COLOR = new Color(0xd6b48e);

export function addAtmosphere(scene: Scene): DirectionalLight {
  const sky = new Sky();
  sky.name = SKY_NAME;
  sky.scale.setScalar(450); // corners stay inside the camera far plane (400)
  const u = sky.material.uniforms;
  u.turbidity.value = 6;
  u.rayleigh.value = 1.6;
  u.mieCoefficient.value = 0.006;
  u.mieDirectionalG.value = 0.86;
  u.sunPosition.value.copy(SUN_DIRECTION);
  scene.add(sky);

  scene.fog = new FogExp2(HAZE_COLOR, 0.009);
  scene.add(new HemisphereLight(0xc6cfdc, 0xa0704c, 1.1));

  const sun = new DirectionalLight(0xffb878, 3.6);
  sun.name = SUN_NAME;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 3;
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -34;
  cam.right = cam.top = 34;
  cam.near = 1;
  cam.far = 220;
  scene.add(sun, sun.target);
  return sun;
}
