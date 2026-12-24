// What a scene script may read from the live game when it is built.
import type { Object3D, Vector3 } from 'three';
import type { TargetView } from '../../ai/target';
import type { CollisionWorld } from '../../core/collision';
import type { Player } from '../../core/types';
import type { Vec3 } from '../keyframes';
import type { Space } from '../space';
import type { Deeds } from './deeds';

export interface StoryRefs {
  readonly scene: Object3D;
  readonly player: Player;
  readonly target: TargetView;
  /** The gameplay camera as play left it (or will pick up): a hand-over shot ends here. */
  readonly followView: { readonly pos: Vec3; readonly look: Vec3 };
  /** Rai Mukund was struck from above: he never saw whose hand it was. */
  readonly unseen: boolean;
  /** What was done on the way: the report turns on it. */
  readonly deeds: Deeds;
  readonly collision: CollisionWorld;
  /** What is drawn around a point, for blocking a scene wherever it has to play. */
  readonly spaceAt: (at: Vector3) => Space;
  /** Puts Arman back where play left him; a scene may have borrowed his body. */
  readonly restorePlayer: () => void;
  /** The city has all its pictures, as far as it is seen from the roofs of the bazaar. */
  readonly cityDrawn: () => boolean;
}
