// The sound catalogue: bank name -> variant files under public/assets/audio/sfx/, plus which bank each surface or
// weapon uses. Add a sound by adding a bank and its files. Clips are level-matched, so `gain` alone sets the balance.
import type { Surface, Weapon } from '../core/events';
import type { Bus } from './mixer';

export interface Bank {
  files: string[];
  /** Max simultaneous voices. */
  cap: number;
  /** Rendered in code (audio/synth.ts) instead of loaded from public/assets/audio/sfx. */
  synth?: boolean;
  gain: number;
  bus: Bus;
  /** Heard this many times further than a footstep would be (a shout, a bell); 1 when absent. */
  carries?: number;
}

function variants(stem: string, count: number, gain: number, cap = 4, bus: Bus = 'sfx', carries = 1): Bank {
  const files = count === 1 ? [stem] : Array.from({ length: count }, (_, i) => `${stem}_${i + 1}`);
  return { files, cap, gain, bus, carries };
}

const synthVariants = (stem: string, count: number, gain: number, cap = 4): Bank => ({ ...variants(stem, count, gain, cap), synth: true });
const voice = (stem: string, count: number, gain: number, cap = 2, carries = 1.6): Bank => variants(stem, count, gain, cap, 'voice', carries);
const scene = (stem: string, count: number, gain: number): Bank => variants(stem, count, gain, 2, 'story');

const BOOTS = Array.from({ length: 6 }, (_, i) => `step_stone_${i + 1}`);

export const BANKS = {
  step_stone: variants('step_stone', 6, 0.42, 3),
  step_dirt: variants('step_dirt', 6, 0.36, 3),
  step_roof: variants('step_roof', 6, 0.5, 3),
  step_wood: variants('step_wood', 6, 0.42, 3),
  step_guard: variants('step_guard', 6, 0.34, 4),
  cloth: variants('cloth', 4, 0.4, 3),
  land_stone: variants('land_stone', 2, 0.6),
  land_roof: variants('land_roof', 2, 0.6),
  land_wood: variants('land_wood', 2, 0.6),
  grip: variants('grip', 3, 0.5),
  scrape: variants('scrape', 2, 0.4, 2),
  effort: variants('effort', 5, 0.36, 2),
  hurt: variants('hurt', 2, 0.55, 2),
  guard_hurt: voice('guard_hurt', 4, 0.4),
  guard_pain: voice('guard_pain', 4, 0.45),
  guard_die: voice('guard_die', 4, 0.5),
  rattle: voice('rattle', 2, 0.26, 2, 1),
  guard_huh: voice('guard_huh', 4, 0.4),
  guard_hmm: voice('guard_hmm', 2, 0.34),
  guard_lost: voice('guard_lost', 2, 0.36),
  // One man raising the alarm: a shout or a short, hard "hey".
  shout: { files: ['shout_1', 'guard_hey_1', 'guard_hey_2'], cap: 2, gain: 0.5, bus: 'voice', carries: 2.4 },
  startle: voice('startle', 3, 0.5, 1),
  swing_light: variants('swing_light', 3, 0.3, 3),
  swing_blade: variants('swing_blade', 3, 0.35, 3),
  swing_heavy: variants('swing_heavy', 3, 0.5, 3),
  // A blow is layered from these by audio/impacts.ts.
  hit_body: variants('hit_body', 4, 0.75, 4),
  hit_cut: variants('hit_cut', 4, 0.6, 4),
  hit_cloth: variants('hit_cloth', 3, 0.35, 3),
  hit_mail: variants('hit_mail', 3, 0.5, 3),
  hit_bone: variants('hit_bone', 3, 0.5, 2),
  body_fall: variants('body_fall', 3, 0.7),
  gear_fall: variants('gear_fall', 3, 0.35, 3),
  // Steel on steel: a blocked cut is short and dead, a parry rings on.
  clash: variants('clash', 4, 0.5, 3, 'sfx', 1.5),
  parry: variants('parry', 3, 0.55, 2, 'sfx', 1.5),
  knife_draw: variants('knife_draw', 3, 0.35, 2),
  sword_draw: variants('sword_draw', 1, 0.42, 2),
  sword_sheath: variants('sword_sheath', 1, 0.42, 2),
  jingle: variants('jingle', 3, 0.4, 2),
  keys: variants('keys', 2, 0.4, 1),
  door: variants('door_1', 1, 0.5, 2),
  bow_draw: synthVariants('bow_draw', 1, 0.6, 3),
  arrow_loose: synthVariants('arrow_loose', 2, 0.6, 3),
  arrow_thud: synthVariants('arrow_thud', 2, 0.7, 4),
  arrow_whiz: synthVariants('arrow_whiz', 1, 0.5, 3),
  archer_warn: synthVariants('archer_warn', 1, 0.6, 2),
  knife_throw: synthVariants('knife_throw', 2, 0.55, 2),
  knife_stick: synthVariants('knife_stick', 2, 0.6, 2),
  whistle: synthVariants('whistle', 1, 0.5, 1),
  wings: variants('wings', 2, 0.4, 2),
  // The great kettledrums over the gate: heard all over the qila, and in the bazaar.
  drum: variants('drum', 1, 0.6, 1, 'ambience', 14),
  smith: variants('smith', 1, 0.3, 1, 'ambience', 2),
  bell: variants('bell', 2, 0.3, 1, 'ambience', 60),
  azan: variants('azan', 1, 0.26, 1, 'ambience', 60),
  // Foley that belongs to a scene.
  quill: scene('quill', 2, 0.3),
  page: scene('page', 2, 0.5),
  stamp: scene('stamp', 1, 0.9),
  cricket: { ...scene('cricket', 2, 0.1), synth: true },
  /** Two men's steps on an empty street. */
  tread: { files: BOOTS, cap: 3, gain: 0.5, bus: 'story' },
} as const satisfies Record<string, Bank>;

export type BankName = keyof typeof BANKS;

export interface Tone { bank: BankName; rate: number; gain: number }

/** What is underfoot: the fort is flagged in stone, the bazaar's street is packed earth. */
export function footstepFor(surface: Surface, inFort: boolean): Tone {
  if (surface === 'plank' || surface === 'prop') return { bank: 'step_wood', rate: surface === 'prop' ? 1.2 : 1, gain: 1 };
  if (inFort) return { bank: 'step_stone', rate: 1, gain: 1 };
  return surface === 'roof' ? { bank: 'step_roof', rate: 1, gain: 1 } : { bank: 'step_dirt', rate: 1, gain: 1 };
}

const LANDINGS: Record<Surface, BankName> = { street: 'land_stone', roof: 'land_roof', plank: 'land_wood', prop: 'land_wood' };

export const landingFor = (surface: Surface): BankName => LANDINGS[surface];

/** How a swing moves the air: a dagger flicks, a talwar sweeps, and a brute's or a finishing blow is slow and low. */
export function swingFor(weapon: Weapon, heavy: boolean): Tone {
  if (weapon === 'fists') return { bank: 'cloth', rate: 0.9, gain: 1.2 };
  if (weapon === 'khanjar') return { bank: 'swing_light', rate: 1, gain: 1 };
  return heavy ? { bank: 'swing_heavy', rate: 1, gain: 1 } : { bank: 'swing_blade', rate: 1, gain: 1 };
}

export function drawFor(weapon: Weapon): BankName {
  return weapon === 'sword' ? 'sword_draw' : weapon === 'khanjar' ? 'knife_draw' : 'sword_sheath';
}
