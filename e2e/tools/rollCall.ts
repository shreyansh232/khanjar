// Who of a scene is really in the picture. A face can be framed, lit and judged while its body is not drawn at all, so
// this asks the renderer which bodies it has drawn, and looks for whoever has the words. Runs inside the page.
import { MathUtils, Vector3, type Camera, type Mesh, type Object3D } from 'three';
import type { Performer } from '../../src/story/performer';
import { spaceAround } from '../../src/story/space';

export interface Scene {
  readonly playing: string | null;
  readonly shot: number;
  /** Everybody on the set, by the id the script gives him. */
  readonly cast: ReadonlyMap<string, Performer>;
  /** Whose faces the shot is about; nobody's in a wide or an insert. */
  readonly framing: readonly { readonly id: string }[];
}

/** For how many looks a line showed the one who said it at all, and his face. */
interface Heard { seen: number; face: number }
/** A nod toward the lens is not enough: his face shows for this share of the time he is in the picture. */
const MOSTLY = 0.5;

/** Whom the subtitles name, by his id in the scripts. */
const VOICES: Record<string, string> = {
  Arman: 'arman', Dayaram: 'elder', 'Rai Mukund': 'mark', 'The clerk': 'clerk', 'Jafar Beg': 'father',
  'Ghazanfar, the naib-kotwal': 'deputy', 'A watchman': 'watchman', 'The mason': 'mason',
};
/** Any of these in the picture shows the man. */
const JOINTS = ['Head', 'spine_03', 'pelvis', 'hand_l', 'hand_r', 'calf_l', 'calf_r'];
/** The picture between the letterbox bars, as a share of half the screen. */
const PICTURE = { x: 1, y: 0.78 };
/**
 * A face turned farther from the lens than this, degrees, has not been shown: in a shot of one man, who owes it, and in
 * a shot of two, who look at each other and are both in profile.
 */
const SHOWN_WITHIN = { alone: 70, together: 90 };
/** Nobody goes undrawn for longer than this many looks: he may have been hired since the last picture. */
const GRACE = 3;

export class RollCall {
  private readonly lines = new Map<string, Heard>();
  /** Who was on the set without being drawn, and in which shot. */
  readonly missing = new Set<string>();
  /** Looks since each body was last drawn. */
  private readonly undrawn = new Map<Object3D, number>();

  constructor(private readonly scene: Object3D, private readonly camera: Camera) {}

  /** How many lines there were. */
  get heard(): number {
    return this.lines.size;
  }

  /** The lines whose speaker was not to be seen, or had his face turned away. */
  faceless(): { line: string; showing: 'nobody' | 'a face turned away' }[] {
    return [...this.lines].filter(([, { seen, face }]) => !seen || face / seen < MOSTLY)
      .map(([line, { seen }]) => ({ line, showing: seen ? 'a face turned away' : 'nobody' }));
  }

  /** Once a frame while the scene plays. */
  look(now: Scene): void {
    for (const [id, { root }] of now.cast) {
      if (!this.undrawn.has(root)) this.follow(root);
      const looks = this.undrawn.get(root)! + 1;
      this.undrawn.set(root, looks);
      if (looks > GRACE) this.missing.add(`${id} in shot ${now.shot}`);
    }
    const subtitle = document.querySelector('.kh-subtitle:not(.kh-hidden)');
    const [name, words] = ['.kh-speaker', '.kh-line'].map((part) => subtitle?.querySelector(part)?.textContent ?? '');
    if (!name) return;
    const line = `${name}: ${words}`;
    const heard = this.lines.get(line) ?? { seen: 0, face: 0 };
    this.lines.set(line, heard);
    const speaker = now.cast.get(VOICES[name]);
    if (!speaker || this.undrawn.get(speaker.root)! > GRACE || !this.shows(speaker.root)) return;
    heard.seen++;
    if (this.facesUs(speaker, now.framing.length)) heard.face++;
  }

  /** Whether his face is toward the lens, in a shot about so many faces. One that is about nobody's owes only the man. */
  private facesUs(speaker: Performer, faces: number): boolean {
    if (!faces) return true;
    const { at, dir } = speaker.face();
    const angle = MathUtils.radToDeg(dir.angleTo(this.camera.getWorldPosition(new Vector3()).sub(at)));
    return angle <= (faces === 1 ? SHOWN_WITHIN.alone : SHOWN_WITHIN.together);
  }

  /** Has the renderer say so whenever it draws any part of `body`. */
  private follow(body: Object3D): void {
    this.undrawn.set(body, 0);
    body.traverse((part) => {
      if (!(part as Mesh).isMesh) return;
      const before = part.onBeforeRender;
      part.onBeforeRender = (...args) => {
        this.undrawn.set(body, 0);
        before.apply(part, args);
      };
    });
  }

  /** Whether some of `body` is inside the picture with nothing of the set before it. */
  private shows(body: Object3D): boolean {
    const eye = this.camera.getWorldPosition(new Vector3());
    return JOINTS.some((joint) => {
      const at = body.getObjectByName(joint)?.getWorldPosition(new Vector3());
      if (!at) return false;
      const { x, y, z } = at.clone().project(this.camera);
      if (z >= 1 || Math.abs(x) > PICTURE.x || Math.abs(y) > PICTURE.y) return false;
      const middle = eye.clone().lerp(at, 0.5);
      return spaceAround(this.scene, [], middle, eye.distanceTo(at) / 2 + 0.5).clear(eye, at);
    });
  }
}
