// Over what is low ahead of him at a run: he takes off from one foot, goes over as high as the thing stands, with a
// hand on top of a high one, and comes down running. Code carries him; the captured leap is shown by how far he has got.
import { Vector3 } from 'three';
import { VAULT_CLIPS, type VaultClip } from '../characters/motion/vaultClips';
import type { LimbTargets, PlayerAction, VaultAnim } from '../core/types';
import { PARKOUR, type Vec3, type VaultLanding } from './parkour';

export const OVER = {
  /** Seconds it takes: what his own speed needs, between these. */
  quickest: 0.5,
  slowest: 0.7,
  /** His lowest foot or knee clears the top by this, m. */
  clear: 0.08,
  /** His take-off foot leaves the ground this far past where it stood, m, and is let go over this much before that. */
  push: 0.25,
  letGo: 0.12,
  /** A take-off foot that is still on its way down is set on its spot over this much, m. */
  set: 0.1,
  /** The top of the leap is at least this far after the take-off and this far before the landing, m. */
  rising: 0.35,
  falling: 0.5,
  /** Over something high the leap is at its top this far before the near side where there is room: his leading leg is over, m. */
  lead: 0.3,
  /**
   * Nearer than this to something high there is no run-up: he goes up before he goes forward, or his leading foot meets
   * its side. Wholly so `short` m closer, holding back that much of his way at the start (under 1), m.
   */
  runUp: 1.15,
  short: 0.25,
  linger: 0.8,
  /** The hand: how far past the near side it goes, how long before and after it is on the top, m of his way. */
  reachIn: 0.2,
  onTop: { from: -0.55, held: -0.3, held2: 0.2, gone: 0.45 },
  /** The wrist stands this high over a top the palm is on, m, and this far inside its sides. */
  wrist: 0.04,
  inside: 0.04,
} as const;

/** How the leap is laid out along the way, m from where it starts: it leaves the ground, is at its top, comes down. */
export interface Course {
  off: number;
  up: number;
  down: number;
  length: number;
  /** How high over the ground his root is carried at the top, m. */
  height: number;
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

/** `planted`: how far ahead of where he starts his take-off ankle stands, m. */
export function courseOver(clip: VaultClip, { over }: VaultLanding, length: number, planted: number): Course {
  // A foot that stands behind him he leaves sooner, but not before he can let go of it.
  const off = clamp(planted + OVER.push, 2 * OVER.letGo, clip.plant[2] + OVER.push);
  const middle = clamp((over.near + over.far) / 2, off + OVER.rising, length - OVER.falling);
  // A deep thing he stays over for as long as it lasts.
  const half = Math.max(0, (over.far - over.near) / 2 - OVER.reachIn);
  const early = over.top >= PARKOUR.handFrom ? over.near - OVER.lead : Infinity;
  const up = Math.max(off + OVER.rising, Math.min(middle - half, early));
  const down = Math.max(up, Math.min(length - OVER.falling, middle + half));
  return { off, up, down, length, height: Math.max(0, over.top + OVER.clear - clip.clear) };
}

/** How high his root is carried at `s` m of the way. */
export function heightAt({ off, up, down, length, height }: Course, s: number): number {
  if (s <= off || s >= length) return 0;
  if (s < up) return height * Math.sin((Math.PI / 2) * ((s - off) / (up - off)));
  return s <= down ? height : height * Math.cos((Math.PI / 2) * ((s - down) / (length - down)));
}

/** The moment of the clip that goes with `s` m of the way. */
export function momentOver({ lift, peak, duration }: VaultClip, { off, up, down, length }: Course, s: number): number {
  if (s <= off) return lift * (s / off);
  if (s < up) return lift + (peak - lift) * ((s - off) / (up - off));
  return s <= down ? peak : peak + (duration - peak) * ((s - down) / (length - down));
}

/** 0 before `from`, 1 from `full` to `until`, 0 again after `gone`. */
function window(s: number, from: number, full: number, until: number, gone: number): number {
  return clamp(Math.min((s - from) / (full - from), (gone - s) / (gone - until)), 0, 1);
}

/** The step he takes off on. */
export interface TakeOff {
  /** The leg that goes first; he pushes off the other. */
  lead: 'l' | 'r';
  /** Where the ankle of the foot he pushes off stands; null while it is off the ground. */
  stance: Vector3 | null;
}

/** From `from` over to `landing` at `speed` m/s or near it; `landed` is told as his feet come down. */
export function jumpOver(from: Vec3, landing: VaultLanding, speed: number, { lead, stance }: TakeOff, landed: () => void): PlayerAction {
  const { over } = landing;
  const length = Math.hypot(landing.x - from.x, landing.z - from.z);
  const dir = { x: (landing.x - from.x) / length, z: (landing.z - from.z) / length };
  const handed = over.top >= PARKOUR.handFrom;
  const side = lead === 'r' ? 'R' : 'L';
  const clip: VaultClip = VAULT_CLIPS[`${handed ? 'Vault_Hand' : 'Vault'}_${side}`];
  const anim: VaultAnim = `${handed ? 'vaultHand' : 'vault'}${side}`;
  const duration = clamp(length / Math.max(speed, 1), OVER.quickest, OVER.slowest);
  // To his left is (dir.z, -dir.x).
  const at = (left: number, up: number, ahead: number): Vector3 =>
    new Vector3(from.x + dir.x * ahead + dir.z * left, from.y + up, from.z + dir.z * ahead - dir.x * left);
  // He pushes off the spot he stands on; a foot in the air comes down where the capture has it.
  const plant = stance ?? at(...clip.plant);
  const course = courseOver(clip, landing, length, (plant.x - from.x) * dir.x + (plant.z - from.z) * dir.z);
  // He leads with one leg, pushes off the other and leans on the hand of the leg he pushes off.
  const foot = lead === 'r' ? 'footL' : 'footR';
  const hand = lead === 'r' ? 'handL' : 'handR';
  const room = (lead === 'r' ? over.left : over.right) - OVER.inside;
  const out = clamp(Math.abs(clip.shoulder[0]) - OVER.inside, 0, Math.max(0, room));
  const press = over.near + Math.min(OVER.reachIn, (over.far - over.near) / 2);
  const onTop = at(lead === 'r' ? out : -out, over.top + OVER.wrist, press);

  const held = handed ? OVER.linger * clamp((OVER.runUp - over.near) / OVER.short, 0, 1) : 0;

  // `s` m into the leap, `ahead` m along the way: the same but for a start beside a high thing.
  const limbs = (s: number, ahead: number): LimbTargets | undefined => {
    const set = stance ? [-1, 0] : [0, OVER.set];
    const planted = window(s, set[0], set[1], course.off - OVER.letGo, course.off);
    const { onTop: when } = OVER;
    const leaning = handed ? window(ahead - press, when.from, when.held, when.held2, when.gone) : 0;
    if (!planted && !leaning) return undefined;
    return {
      firm: true,
      ...(planted && { [foot]: plant }),
      ...(leaning && { [hand]: onTop, palm: new Vector3(0, 1, 0) }),
      share: { [foot]: planted, [hand]: leaning },
    };
  };

  let time = 0;
  return {
    update(dt) {
      time += dt;
      const share = Math.min(1, time / duration);
      const s = share * length;
      const gone = share - held * share * (1 - share) ** 2;
      if (share >= 1) landed();
      const position = {
        x: from.x + (landing.x - from.x) * gone,
        y: from.y + (landing.y - from.y) * gone + heightAt(course, s),
        z: from.z + (landing.z - from.z) * gone,
      };
      const face = Math.atan2(dir.x, dir.z);
      return { position, face, anim, clipTime: momentOver(clip, course, s), limbs: limbs(s, gone * length), done: share >= 1 };
    },
  };
}
