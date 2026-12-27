// Step ten of the contract: the real Mukund, in the hall with no lamps. How he sits among the sacks with his book, the
// letter that brings him out to his desk, and when he cannot have seen who struck him.
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type { Target } from '../ai/target';
import type { KillKind } from '../core/events';
import type { GameContext, LimbTargets, Player } from '../core/types';
import { DAFTAR, HALL } from '../world/fortPalaceRooms';
import type { Optional } from './fortRules';
import { beside, isBehind, type Offset } from './holdPose';
import type { Interaction } from './interactions';
import { inDarkHall, type Place } from './places';

/** Sitting on a sack, from where he stands, [ahead, left, up] m: hips, where the chest leans, hands, feet, the book. */
const SEATED = {
  pelvis: [0, 0, 0.58] as Offset, chest: [0.16, 0, 1.08] as Offset,
  handL: [0.3, 0.13, 0.67] as Offset, handR: [0.3, -0.13, 0.67] as Offset,
  footL: [0.4, 0.3, 0.09] as Offset, footR: [0.4, -0.3, 0.09] as Offset,
  book: [0.34, 0, 0.64] as Offset,
};
/** Where the book lies by him once he is down. */
const FALLEN_BOOK: Offset = [0.15, 0.5, 0.03];
/** How long he reads at his desk what is written about him, s. */
const READS = 40;
/** Under this a man in the lattice's footprint has come through it; over this he is not merely up on the sacks, m. */
const THROUGH = { below: 5.5, above: 2.2 } as const;

/** Too dark to see far: the one who looks or the one looked for is in the hall. */
export const inTheDark = (guard: Place, player: Place): boolean => inDarkHall(guard) || inDarkHall(player);

/** Whether a man here is on his way down through the broken lattice. */
export function throughLattice({ x, y, z }: Place): boolean {
  const { x0, x1, z0, z1 } = HALL.lattice;
  return x > x0 && x < x1 && z > z0 && z < z1 && y > THROUGH.above && y < THROUGH.below;
}

/** He never sees who it was: struck from above, or from behind, unwarned, by one who came down through his roof. */
export const neverSaw = (how: KillKind, byLattice: boolean, atEase: boolean, behind: boolean): boolean =>
  how === 'drop' || (byLattice && atEase && behind);

export interface DarkHallDeps {
  readonly ctx: GameContext;
  readonly player: Player;
  readonly mukund: Target;
  /** Ghazanfar's letter is in Arman's sash. */
  readonly letter: () => boolean;
  /** The man at the desk has told, or cannot. */
  readonly deskDone: () => boolean;
  readonly done: ReadonlySet<Optional>;
  readonly toast: (text: string) => void;
}

export class DarkHall {
  /** E at the desk. */
  readonly send: Interaction;
  /** Arman has stood in the hall with him there, so he knows who the real one is. */
  entered = false;
  private byLattice = false;
  private sent = false;
  private readonly book = openBook();
  private readonly seat: LimbTargets;

  constructor(private readonly deps: DarkHallDeps) {
    const { ctx, mukund, toast } = deps;
    // Facing north, to the window: the way the mission stands him there.
    this.seat = sitting(new Vector3(HALL.seat[0], 0, HALL.seat[1]), 0);
    ctx.scene.add(this.book);
    const [x, z] = DAFTAR.desk;
    this.send = {
      id: 'send', at: () => ({ x, y: 0, z }), label: 'Send him the letter', reach: 2.2, discoverAt: 30,
      available: () => !this.sent && deps.letter() && deps.deskDone() && mukund.atRest,
      perform: () => {
        this.sent = true;
        mukund.send({ to: DAFTAR.desk, stay: READS, facing: 0, pose: 'kneel' });
        toast('Sent. He will come to see what is written of him');
      },
    };
  }

  /** Every step of play, after the fighting. */
  update(): void {
    const { player, mukund } = this.deps;
    const at = player.position;
    if (inDarkHall(at)) this.entered ||= mukund.present;
    else if (at.y < THROUGH.below) this.byLattice = false;
    if (throughLattice(at)) this.byLattice = true;
    const seated = mukund.atRest;
    mukund.character.setLimbTargets(seated ? this.seat : null);
    this.lay(seated);
  }

  /** Whether he dies, struck as `how`, without having seen who it was. */
  unawares(how: KillKind): boolean {
    const { player, mukund } = this.deps;
    const behind = isBehind(mukund.position, mukund.character.root.rotation.y, player.position);
    return neverSaw(how, this.byLattice, !mukund.fleeing, behind);
  }

  reset(): void {
    this.entered = this.byLattice = this.sent = false;
  }

  /** The book is on his knee while he sits, and by him once he is down, until it is taken. */
  private lay(seated: boolean): void {
    const { mukund, done } = this.deps;
    const fallen = !mukund.alive;
    // Neither is there for a man who has not yet taken the clerk's pass.
    this.book.visible = mukund.present && !done.has('ledger') && (seated || fallen);
    if (!this.book.visible) return;
    const facing = mukund.character.root.rotation.y;
    beside(mukund.position, facing, fallen ? FALLEN_BOOK : SEATED.book, this.book.position);
    this.book.rotation.y = facing;
  }
}

function sitting(at: Vector3, facing: number): LimbTargets {
  const point = (offset: Offset): Vector3 => beside(at, facing, offset, new Vector3());
  const { pelvis, chest, handL, handR, footL, footR } = SEATED;
  return { pelvis: point(pelvis), chest: point(chest), handL: point(handL), handR: point(handR), footL: point(footL), footR: point(footR) };
}

/** A clerk's book, open: two pale leaves on a dark board. */
function openBook(): Group {
  const book = new Group();
  const board = new Mesh(new BoxGeometry(0.4, 0.025, 0.28), new MeshStandardMaterial({ color: '#4a1f18', roughness: 0.8 }));
  const leaf = new BoxGeometry(0.18, 0.02, 0.26);
  const paper = new MeshStandardMaterial({ color: '#e9dcbb', roughness: 0.9 });
  book.add(board);
  for (const side of [-1, 1]) {
    const page = new Mesh(leaf, paper);
    page.position.set(side * 0.095, 0.02, 0);
    page.rotation.z = side * 0.08;
    book.add(page);
  }
  return book;
}
