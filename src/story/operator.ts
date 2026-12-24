// The camera operator: reads the place and the actors as they stand right now, asks the picker for a setup, and
// turns it into a slow move toward the face. Remembers which side of two people it is on, so cuts do not flip them.
import { Vector3, type DirectionalLight, type Object3D } from 'three';
import type { CollisionWorld } from '../core/collision';
import { SUN_NAME } from '../render/atmosphere';
import type { CameraKey } from './keyframes';
import { onHisBack, turnedFrom } from './likeness';
import type { Face, Performer } from './performer';
import { ELBOW_ROOM, framed, pickSingle, pickTwo, project, visibility, type Line, type Picked, type Surroundings } from './picker';
import { spaceAround, type Space } from './space';

/** How far around the actors the set is read, m; and how far they may move before it is read again. */
const REACH = 6.5;
const REREAD = 2;
/** A view of one person scoring less than this hides his face. */
const HOPELESS = 0.05;
/** Where no view of him shows even this much of his face, there is none worth cutting to. */
const HIDDEN = 0.5;
/** A view of two people that shows less of either face than this is given up for one of them alone. */
const BOTH_SEEN = 0.8;
/** A close-up taken again uses the setup it had, unless the face has moved farther than this, m. */
const SAME_PLACE = 0.12;
/** Nothing solid for this far, m: that is sky. */
const HORIZON = 60;

/** Shot sizes, as the share of the frame's height a head fills. */
export const SIZE = { extreme: 0.4, close: 0.3, medium: 0.19, pair: 0.13, wide: 0.085 } as const;

export interface FrameOpts {
  readonly size: number;
  /** Length of the shot, s: the push-in lasts all of it. */
  readonly seconds: number;
  /** Who the subject is talking to: keeps the camera on one side of the line between them. */
  readonly with?: string;
  /** How far the camera creeps in, as a share of its distance. */
  readonly push?: number;
  /** Keeps the camera this far from everyone, m, where there is room to: someone is about to fall. */
  readonly berth?: number;
  /** The floor where the subject is about to come down: the camera keeps its berth from the whole way there. */
  readonly fallsTo?: Vector3;
  /** Who should not be seen in this shot, by id. */
  readonly without?: readonly string[];
  /** He wears a helmet with a mail curtain: a close-up of him is taken from in front, not in profile. */
  readonly helmet?: boolean;
}

/** One face the current shot is about, as the camera sees it. */
export interface FramedFace {
  readonly id: string;
  readonly at: readonly [number, number, number];
  readonly x: number;
  readonly y: number;
  /** 0..1 of the face in clear view; 0 for somebody who is not drawn. */
  readonly seen: number;
  readonly inFrame: boolean;
}

export interface Lens { readonly position: Vector3; readonly fov: number; readonly aspect: number; getWorldDirection(v: Vector3): Vector3 }

export class Operator {
  private space: Space | null = null;
  private readonly center = new Vector3();
  private readonly sides = new Map<string, number>();
  /** The close-ups of this scene so far, by whom they show and how large. */
  private readonly setups = new Map<string, { readonly picked: Picked; readonly at: Vector3 }>();
  private subjects: string[] = [];
  private shaded = 0;

  constructor(
    private readonly scene: Object3D, private readonly collision: CollisionWorld, private readonly lens: Lens,
    private readonly cast: () => ReadonlyMap<string, Performer>,
  ) {}

  /** Forgets the last scene. */
  reset(): void {
    this.space = null;
    this.sides.clear();
    this.setups.clear();
    this.subjects = [];
  }

  /** A shot that does not follow anyone's face (a wide, an insert). */
  release(): void {
    this.subjects = [];
    this.shaded = 0;
  }

  /** 0..1: how dark the faces of this shot are to the lens, light being behind them. */
  get shade(): number {
    return this.shaded;
  }

  /** The shot is about one person only. */
  get alone(): boolean {
    return this.subjects.length === 1;
  }

  /** One face. */
  single(id: string, opts: FrameOpts): CameraKey[] {
    const subject = this.performer(id).face();
    const fall = opts.fallsTo && { a: subject.at, b: opts.fallsTo };
    const around = { ...this.surroundings(subject.at, new Map([[id, subject]]), opts.without), fall };
    const line = this.line(id, opts.with);
    const setup = `${id} ${opts.size}`;
    let picked = this.asBefore(setup, subject, around)
      ?? withRoom(opts.berth, (berth) => pickSingle({ subject, size: opts.size, line, helmet: opts.helmet }, { ...around, berth }));
    // No such view in a place this tight (a stair): closer up, rather than from behind a wall.
    for (const size of [SIZE.medium, SIZE.close]) {
      if (picked.score < HOPELESS && size > opts.size) picked = pickSingle({ subject, size, line, helmet: opts.helmet }, around);
    }
    this.subjects = [id];
    if (picked.seen < HIDDEN) return this.hold(opts.seconds);
    this.setups.set(setup, { picked, at: subject.at });
    this.shaded = picked.shade;
    this.keepSide(id, opts.with, picked.side);
    return move(picked, opts);
  }

  /** The picture stays as it is, at the start of a scene as play left it: whoever is hidden speaks over that rather than from behind a wall. */
  private hold(seconds: number): CameraKey[] {
    const { position, fov } = this.lens;
    const view = { pos: position.toArray(), look: this.lens.getWorldDirection(new Vector3()).add(position).toArray(), fov };
    this.shaded = 0;
    return [{ t: 0, ...view }, { t: seconds, ...view }];
  }

  /** The setup this face had before, if it is still there to be seen from it. */
  private asBefore(setup: string, subject: Face, around: Surroundings): Picked | undefined {
    const before = this.setups.get(setup);
    if (!before || around.fall || before.at.distanceTo(subject.at) > SAME_PLACE) return undefined;
    const { picked } = before;
    return framed(subject, picked, around.aspect) && visibility(subject, picked.pos, around) >= picked.seen ? picked : undefined;
  }

  /** Two faces in one frame, or `a` alone where no place shows both. */
  two(a: string, b: string, opts: FrameOpts): CameraKey[] {
    const faces = [this.performer(a).face(), this.performer(b).face()] as const;
    const middle = faces[0].at.clone().add(faces[1].at).multiplyScalar(0.5);
    const around = this.surroundings(middle, new Map([[a, faces[0]], [b, faces[1]]]), opts.without);
    const line = this.line(a, b);
    const brief = { subjects: faces, size: opts.size, line: line && { ...line, side: line.side || betterSide(faces, line, around) } };
    const showing = (line = brief.line): Picked => withRoom(opts.berth, (berth) => pickTwo({ ...brief, line }, { ...around, berth }));
    const showsBoth = (p: Picked): boolean => p.seen >= BOTH_SEEN && !faces.some((face) => turnedFrom(face, p.pos));
    let picked = showing();
    // It shows afresh where everyone is, so it may cross to their other side rather than show the back of a head.
    if (line && !showsBoth(picked)) {
      const across = showing({ ...line, side: 0 });
      if (showsBoth(across)) picked = across;
    }
    // No room for both (a stair, a doorway): the one who matters, alone, and close enough to leave the other out of it.
    if (picked.seen < BOTH_SEEN) return this.single(a, { ...opts, size: SIZE.close, with: b });
    this.subjects = [a, b];
    this.shaded = picked.shade;
    // The close-ups that follow keep to the side that is best for them, even where only the other one had room for both.
    this.keepSide(a, b, brief.line?.side || picked.side);
    return move(picked, opts);
  }

  /** The set around `at`, for blocking actors as well as cameras. */
  spaceAt(at: Vector3): Space {
    if (!this.space || this.center.distanceTo(at) > REREAD) {
      this.scene.updateMatrixWorld();
      this.space = spaceAround(this.scene, this.collision.colliders, at, REACH);
      this.center.copy(at);
    }
    return this.space;
  }

  /** How the faces this shot is about look through the lens now. */
  framing(): FramedFace[] {
    const { position: pos, fov, aspect } = this.lens;
    const look = this.lens.getWorldDirection(new Vector3()).add(pos);
    return this.subjects.map((id) => {
      const performer = this.performer(id);
      const face = performer.face();
      const around = this.surroundings(face.at, new Map([[id, face]]));
      const { x, y } = project(face.at, { pos, look, fov }, aspect);
      return {
        id, at: face.at.toArray(), x, y, seen: performer.root.visible ? visibility(face, pos, around) : 0, inFrame: framed(face, { pos, look, fov }, aspect),
      };
    });
  }

  /** Where an actor's face is on screen, from 0 to 1 across and down, and how big: for the focus of the picture. */
  locate(id: string): { x: number; y: number; size: number } {
    const { position: pos, fov, aspect } = this.lens;
    const { x, y, depth } = project(this.performer(id).face().at, { pos, look: this.lens.getWorldDirection(new Vector3()).add(pos), fov }, aspect);
    return { x: (x + 1) / 2, y: (1 - y) / 2, size: 0.12 / (Math.max(0.1, depth) * Math.tan((fov * Math.PI) / 360)) };
  }

  faceOf(id: string): Vector3 {
    return this.performer(id).face().at;
  }

  private performer(id: string): Performer {
    const performer = this.cast().get(id);
    if (!performer) throw new Error(`no actor ${id} on the set to frame`);
    return performer;
  }

  /** `faces` are the ones being judged: the picker must be able to tell a face from its own head. */
  private surroundings(at: Vector3, faces: ReadonlyMap<string, Face>, without: readonly string[] = []): Surroundings {
    const people = new Map([...this.cast()].map(([id, p]) => [faces.get(id) ?? p.face(), p.limbs()] as const));
    return {
      space: this.spaceAt(at), people, floor: this.collision.groundAt(at.x, at.z, at.y), aspect: this.lens.aspect, sun: this.sun(),
      sky: (from, toward) => this.collision.lineOfSight(from, from.clone().addScaledVector(toward, HORIZON)),
      without: without.filter((id) => this.cast().has(id)).map((id) => this.performer(id).face()),
    };
  }

  private sun(): Vector3 | undefined {
    const light = this.scene.getObjectByName(SUN_NAME) as DirectionalLight | undefined;
    return light?.isDirectionalLight ? light.position.clone().sub(light.target.position).normalize() : undefined;
  }

  private line(a: string, b: string | undefined): Line | undefined {
    if (!b || !this.cast().has(b)) return undefined;
    const [from, to] = [a, b].sort().map((id) => this.performer(id).face().at);
    return { from, to, side: this.sides.get(pairOf(a, b)) ?? 0 };
  }

  private keepSide(a: string, b: string | undefined, side: number): void {
    if (b && side !== 0 && !this.sides.has(pairOf(a, b))) this.sides.set(pairOf(a, b), side);
  }
}

/** Picks with the room asked for, then with less: tighter than asked is still better than losing a face. */
function withRoom(asked: number | undefined, pick: (berth: number | undefined) => Picked): Picked {
  let picked = pick(asked);
  for (let berth = (asked ?? 0) * 0.7; picked.score < HOPELESS && berth > ELBOW_ROOM; berth *= 0.7) picked = pick(berth);
  return picked;
}

/** The side of the line from which both close-ups that will follow look best; a man on his back has only one good side. */
function betterSide(faces: readonly [Face, Face], line: Line, around: Surroundings): number {
  const fallen = faces.filter(onHisBack);
  const worst = (side: number): number => Math.min(...(fallen.length ? fallen : faces).map((subject) => pickSingle({ subject, size: SIZE.close, line: { ...line, side } }, around).score));
  return worst(1) >= worst(-1) ? 1 : -1;
}

const pairOf = (a: string, b: string): string => [a, b].sort().join('|');

/** A setup as a slow push toward the subject; the way in was already checked, it is the line of sight. */
function move({ pos, look, fov }: Picked, { seconds, push = 0.07 }: FrameOpts): CameraKey[] {
  const closer = pos.clone().lerp(look, push);
  return [{ t: 0, pos: pos.toArray(), look: look.toArray(), fov }, { t: seconds, pos: closer.toArray(), look: look.toArray(), fov }];
}
