// The Qasid's courier pigeon: the bird, and the wicker basket it waits in on the overlook. That the couriers read a
// fort from what a pigeon does over it is this story's invention; that Agra kept pigeons on its roofs is not.
import { CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, type BufferGeometry, type Object3D, type Scene } from 'three';
import { foldedWing, head, innerWing, legs, neck, NECK_LENGTH, outerWing, STANDS, tail, trunk, WRIST } from '../world/pigeonShape';
import { PIGEON_BASKET } from './places';

const PLUMAGE = new MeshStandardMaterial({ vertexColors: true, roughness: 0.68, side: DoubleSide });
/** The neck shines as it turns. */
const SHINING = new MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.35, side: DoubleSide });
const WICKER = new MeshStandardMaterial({ color: 0x9c7440, roughness: 0.95 });
const WICKER_DARK = new MeshStandardMaterial({ color: 0x6d4d28, roughness: 0.95 });
const STRAW = new MeshStandardMaterial({ color: 0xc2a45c, roughness: 1 });
/** She stands on this much straw, m, so that she looks out over the rim. */
const STRAW_DEEP = 0.09;

/** Wing beats a second, how far a wing lifts, radians, and the share of time it glides. */
const BEATS = 6.5;
const LIFT = 0.95;
/** The outer half of the wing follows the inner by this much of a beat, and bends this far, radians. */
const TRAIL = 0.16;
const BEND = 0.6;
/** On the way up the hand is drawn back this far, radians: a wing is spread only to push. */
const DRAWN_BACK = 0.5;
const GLIDE = 0.35;
/** How a bird holds itself, radians: on its feet it is upright with its head level, in the air it is stretched out. */
const STANDING = { body: -0.42, neck: -0.62, tail: 0.42 };
const FLYING = { body: 0, neck: -0.08, tail: 1 };

export interface Bird {
  readonly root: Group;
  /** Wings at `t` seconds; `flying` false folds them. */
  pose(t: number, flying: boolean): void;
  /** Turns the head alone, radians. */
  look(aside: number): void;
}

/** A pigeon facing +Z, its breast at the origin. */
export function makePigeon(): Bird {
  const root = new Group();
  root.name = 'pigeon';
  const body = joint(root);
  part(body, trunk());
  const throat = joint(body, 0, 0.018, 0.078);
  part(throat, neck(), SHINING);
  const skull = joint(throat, 0, 0, NECK_LENGTH);
  part(skull, head());
  const fan = part(body, tail());
  const feet = part(root, legs());
  const wings = [1, -1].map((side) => {
    const folded = part(body, foldedWing());
    folded.scale.x = side;
    const shoulder = joint(body, side * 0.04, 0.032, 0.035);
    shoulder.scale.x = side;
    part(shoulder, innerWing());
    const wrist = joint(shoulder, WRIST);
    part(wrist, outerWing());
    return { folded, shoulder, wrist, side };
  });
  return {
    root,
    look(aside) { skull.rotation.y = aside; },
    pose(t, flying) {
      const held = flying ? FLYING : STANDING;
      body.rotation.x = held.body;
      throat.rotation.x = held.neck;
      skull.rotation.x = -held.body - held.neck;
      fan.scale.x = held.tail;
      feet.visible = !flying;
      const gliding = Math.sin(t * 0.9) > 1 - 2 * GLIDE;
      const beat = t * BEATS * Math.PI * 2;
      for (const { folded, shoulder, wrist, side } of wings) {
        folded.visible = !flying;
        shoulder.visible = flying;
        shoulder.rotation.z = side * (gliding ? 0.18 + 0.05 * Math.sin(t * 3) : Math.sin(beat) * LIFT);
        wrist.rotation.z = gliding ? -0.12 : Math.sin(beat - TRAIL * Math.PI * 2) * BEND - 0.1;
        wrist.rotation.y = gliding ? 0 : Math.max(0, Math.cos(beat)) * DRAWN_BACK;
      }
    },
  };
}

function joint(parent: Object3D, x = 0, y = 0, z = 0): Group {
  const group = new Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

function part(parent: Object3D, geometry: BufferGeometry, material = PLUMAGE): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

/** The basket on the overlook with the bird in it until it is let go. */
export class PigeonBasket {
  private readonly bird = makePigeon();
  private clock = 0;

  constructor(scene: Scene) {
    const { x, y, z } = PIGEON_BASKET;
    const basket = new Group();
    basket.name = 'pigeon-basket';
    basket.position.set(x, y, z);
    const weave = (geometry: BufferGeometry, material: MeshStandardMaterial, height: number): void => {
      const mesh = part(basket, geometry, material);
      mesh.position.y = height;
      mesh.receiveShadow = true;
    };
    weave(new CylinderGeometry(0.27, 0.22, 0.26, 14, 1, true), WICKER, 0.13);
    weave(new CylinderGeometry(0.24, 0.22, STRAW_DEEP, 14), STRAW, STRAW_DEEP / 2);
    for (const height of [0.05, 0.14, 0.25]) weave(new CylinderGeometry(0.265 + height * 0.05, 0.255 + height * 0.05, 0.025, 14, 1, true), WICKER_DARK, height);
    this.bird.root.position.y = STRAW_DEEP + STANDS;
    this.bird.root.rotation.y = -Math.PI / 2;
    this.bird.pose(0, false);
    basket.add(this.bird.root);
    scene.add(basket);
  }

  /** The bird is home (or gone). */
  set home(home: boolean) { this.bird.root.visible = home; }

  /** It looks about, the way pigeons do: in jerks. */
  update(dt: number): void {
    this.clock += dt;
    this.bird.look(Math.round(Math.sin(this.clock * 0.8) * 2) * 0.35);
  }
}
