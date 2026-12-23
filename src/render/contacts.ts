// The nearest people as a few round shapes each, so the shading pass can darken the ground they stand on and the wall
// they lean against. The depth picture alone cannot: from the camera a man's own coat hides the ground under him.
import { Vector3, Vector4, type Object3D, type PerspectiveCamera } from 'three';

export const MOST_PEOPLE = 10;
/** Bone each ball follows, its radius, and how far it hangs below the bone (m). */
const BALLS = [
  { bone: 'foot_l', radius: 0.11, drop: 0.03 }, { bone: 'foot_r', radius: 0.11, drop: 0.03 },
  { bone: 'calf_l', radius: 0.1, drop: 0.12 }, { bone: 'calf_r', radius: 0.1, drop: 0.12 },
  { bone: 'pelvis', radius: 0.3, drop: 0.12 },
] as const;
export const BALLS_EACH = BALLS.length;

/** Camera-space centre and radius of every ball, person after person; the first `people` are in use. */
export const contacts = {
  balls: Array.from({ length: MOST_PEOPLE * BALLS_EACH }, () => new Vector4()),
  people: 0,
};

const AT = new Vector3();

export function contactBones(root: Object3D): Object3D[] {
  return BALLS.map(({ bone }) => root.getObjectByName(bone)).filter((b): b is Object3D => !!b);
}

/** Places the balls for `people` (bones from `contactBones`), nearest first. Matrices must be up to date. */
export function placeContacts(people: readonly (readonly Object3D[])[], camera: PerspectiveCamera): void {
  contacts.people = Math.min(people.length, MOST_PEOPLE);
  for (let i = 0; i < contacts.people; i++) {
    for (const [j, bone] of people[i].entries()) {
      AT.setFromMatrixPosition(bone.matrixWorld);
      AT.y -= BALLS[j].drop;
      AT.applyMatrix4(camera.matrixWorldInverse);
      contacts.balls[i * BALLS_EACH + j].set(AT.x, AT.y, AT.z, BALLS[j].radius);
    }
  }
}
