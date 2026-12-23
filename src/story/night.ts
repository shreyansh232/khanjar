// Night, for a scene played by an evening sun: the sky goes out, the sun becomes a low moon and the haze turns blue, so
// that lamps are what lights the street. Everything is put back when the scene cuts away. Only strengths and colours
// change: adding or removing a light would recompile every material in the world.
import { Color, DirectionalLight, HemisphereLight, type Fog, type Light, type Object3D, type Scene } from 'three';
import { SKY_NAME } from '../render/atmosphere';

const MOON = new Color(0x9fb4e0);
const DARK_HAZE = new Color(0x0a1020);
/** What is left of the sun as a moon, and of the light that comes from the whole sky. */
const LEFT = { sun: 0.2, sky: 0.42 };

export class Night {
  private undo: (() => void)[] = [];

  constructor(private readonly scene: Scene) {}

  set(night: boolean): void {
    if (night === this.undo.length > 0) return;
    if (night) this.fall();
    else {
      for (const back of this.undo) back();
      this.undo = [];
    }
  }

  private fall(): void {
    const { scene } = this;
    const lit = scene.environmentIntensity;
    scene.environmentIntensity = lit * LEFT.sky;
    this.undo.push(() => { scene.environmentIntensity = lit; });
    this.hide(scene.getObjectByName(SKY_NAME));
    if (scene.fog) this.tint((scene.fog as Fog).color, DARK_HAZE);
    scene.traverse((o) => {
      if (o instanceof DirectionalLight) this.dim(o, LEFT.sun);
      else if (o instanceof HemisphereLight) this.dim(o, LEFT.sky);
    });
  }

  private hide(sky: Object3D | undefined): void {
    if (!sky) return;
    sky.visible = false;
    this.undo.push(() => { sky.visible = true; });
  }

  private dim(light: Light, share: number): void {
    const { intensity } = light;
    light.intensity = intensity * share;
    this.undo.push(() => { light.intensity = intensity; });
    this.tint(light.color, MOON);
  }

  private tint(colour: Color, to: Color): void {
    const was = colour.clone();
    colour.copy(to);
    this.undo.push(() => { colour.copy(was); });
  }
}
