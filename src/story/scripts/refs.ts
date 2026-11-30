// What a scene script may read from the live game when it is built.
import type { TargetView } from '../../ai/target';
import type { Player } from '../../core/types';
import type { Vec3 } from '../keyframes';

export interface StoryRefs {
  readonly player: Player;
  readonly target: TargetView;
  /** The gameplay camera as play left it (or will pick up): a hand-over shot ends here. */
  readonly followView: { readonly pos: Vec3; readonly look: Vec3 };
  /** Arman took Mukund's ledger from the daftar chest. */
  readonly ledger: boolean;
  /** Puts Arman back where play left him; a scene may have borrowed his body. */
  readonly restorePlayer: () => void;
}
