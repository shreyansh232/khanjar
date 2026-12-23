// The underside of a shoe, as three points that ride on the foot: under the heel, under the ball and under the toes.
// A clip made for other legs and shoes may press them into the ground; this says how far.
import { type Matrix4, type Object3D, Vector3 } from 'three';

/** The heel sits this far behind the ankle and the toes this far past the ball of the foot, m. */
const HEEL = 0.05;
const TOES = 0.08;

const POINT = new Vector3();
const AHEAD = new Vector3();

export class Sole {
  private readonly points: ReadonlyArray<{ bone: Object3D; at: Vector3 }>;

  /** The body must be standing flat on `floor` (world height), its matrices up to date. */
  constructor(foot: Object3D, ball: Object3D, floor: number) {
    const [ankle, front] = [foot, ball].map((bone) => bone.getWorldPosition(new Vector3()).setY(floor));
    AHEAD.subVectors(front, ankle).normalize();
    this.points = [
      { bone: foot, at: ankle.clone().addScaledVector(AHEAD, -HEEL) },
      { bone: foot, at: front.clone() },
      { bone: ball, at: front.clone().addScaledVector(AHEAD, TOES) },
    ];
    for (const { bone, at } of this.points) bone.worldToLocal(at);
  }

  /** Height of its lowest point in the pose now on the skeleton, moved by `by`; world. */
  lowest(by: Matrix4): number {
    let low = Infinity;
    for (const { bone, at } of this.points) low = Math.min(low, POINT.copy(at).applyMatrix4(bone.matrixWorld).applyMatrix4(by).y);
    return low;
  }
}
