// Night, for a scene played by an evening sun: the sky goes out, the sun becomes a low moon and the haze turns blue, so
// that lamps are what lights the street. Everything is put back when the scene cuts away. Only strengths and colours
// change, and the world's few lamplights move to the torches here: adding a light would recompile every material.
import { Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, Vector3, type Fog, type Light, type Object3D, type Scene } from 'three';
import { SKY_NAME } from '../render/atmosphere';
import { flameMesh } from '../world/flames';
import { hangLamps } from '../world/fortLights';

const MOON = new Color(0x9fb4e0);
const DARK_HAZE = new Color(0x0a1020);
/** What is left of the sun as a moon, and of the light that comes from the whole sky. */
const LEFT = { sun: 0.2, sky: 0.42 };

/** Fire baskets on poles: one on each side of the gate, and two in the street behind it, so that a street is there to be seen. */
const TORCHES: readonly (readonly [x: number, z: number])[] = [[-3.2, 50.4], [3.5, 50.4], [-2.6, 60.5], [2.4, 67]];
const POLE = 2.3;
const FLAME = 0.5;

export class Night {
  private undo: (() => void)[] = [];
  /** In the world from the start, unlit and unseen, so that they are made ready with everything else before the game begins. */
  private readonly torches = makeTorches();

  constructor(private readonly scene: Scene) {
    this.torches.visible = false;
    scene.add(this.torches);
  }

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
    this.lightTorches();
  }

  private lightTorches(): void {
    this.torches.visible = true;
    const takeDown = hangLamps(TORCHES.map(([x, z]) => new Vector3(x, POLE + FLAME, z)));
    this.undo.push(() => { this.torches.visible = false; takeDown(); });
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

function makeTorches(): Group {
  const iron = new MeshStandardMaterial({ color: 0x2a2420, roughness: 0.8, metalness: 0.4 });
  const pole = new CylinderGeometry(0.03, 0.04, POLE, 8).translate(0, POLE / 2, 0);
  const basket = new CylinderGeometry(0.17, 0.09, 0.22, 8, 1, true).translate(0, POLE + 0.05, 0);
  const torches = new Group();
  torches.name = 'story:torches';
  for (const [x, z] of TORCHES) {
    for (const part of [pole, basket]) {
      const mesh = new Mesh(part, iron);
      mesh.position.set(x, 0, z);
      mesh.castShadow = false; // its own flame would throw it, and these lights cast none
      torches.add(mesh);
    }
  }
  torches.add(flameMesh(TORCHES.map(([x, z]) => ({ at: [x, POLE + 0.08, z], height: FLAME, smokes: false }))));
  return torches;
}
