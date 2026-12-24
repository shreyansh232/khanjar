// Pure rules of the fort mission: the restricted area, who the player may blend with, and the optional
// objectives. Positions come from world/fortPlan.ts; nothing here touches the scene.
import type { BoxSpec } from '../world/fortLayout';

/** Suspicion fills this much faster for a trespasser inside the fort (tunable). */
export const RESTRICTED_RATE = 2;
/** Where a guard decides someone is in the fort's restricted ground. */
export function inBox(p: { x: number; y: number; z: number }, box: BoxSpec): boolean {
  return p.x >= box[0] && p.x <= box[3] && p.y >= box[1] - 0.5 && p.y <= box[4] && p.z >= box[2] && p.z <= box[5];
}

export function inRestricted(p: { x: number; y: number; z: number }, areas: readonly BoxSpec[]): boolean {
  return areas.some((a) => inBox(p, a));
}

/** Detection multiplier: trespassing in the fort reads sharply, elsewhere normally. */
export function suspicionScale(restricted: boolean): number {
  return restricted ? RESTRICTED_RATE : 1;
}

/** Inside the fort only the porters at the gate are a crowd to hide in; outside, any civilians count. */
export function blendCrowd<T>(restricted: boolean, porters: readonly T[], street: readonly T[]): readonly T[] {
  return restricted ? porters : [...porters, ...street];
}

export type Optional = 'key' | 'cells' | 'sacks' | 'backDoor' | 'ledger' | 'page';

const OPTIONAL_LABELS: Record<Optional, string> = {
  key: 'Lifted the havildar’s key',
  cells: 'Freed the prisoners in the cells',
  sacks: 'Saw what lies under the marble',
  backDoor: 'Unbarred the daftar’s back door',
  ledger: 'Took Mukund’s ledger',
  page: 'Had the clerk put it on paper',
};

/** The optional objectives finished, in a fixed order, as sentences for the end screen. */
export function optionalLines(done: ReadonlySet<Optional>): string[] {
  return (Object.keys(OPTIONAL_LABELS) as Optional[]).filter((k) => done.has(k)).map((k) => OPTIONAL_LABELS[k]);
}
