// The sound catalogue: bank name -> variant files under public/assets/audio/sfx/, plus
// which bank each surface or weapon uses. Add a sound by adding a bank and the files.
import type { Surface, Weapon } from '../core/events';

export interface Bank {
  files: string[];
  /** Max simultaneous voices. */
  cap: number;
  /** Rendered in code (audio/synth.ts) instead of loaded from public/assets/audio/sfx. */
  synth?: boolean;
  /** Base level; clips are peak-normalised, so this sets the balance between banks. */
  gain: number;
}

function variants(stem: string, count: number, gain: number, cap = 4): Bank {
  const files = count === 1 ? [stem] : Array.from({ length: count }, (_, i) => `${stem}_${i + 1}`);
  return { files, cap, gain };
}

function synthVariants(stem: string, count: number, gain: number, cap = 4): Bank {
  return { ...variants(stem, count, gain, cap), synth: true };
}

export const BANKS = {
  step_stone: variants('step_stone', 4, 0.7, 3),
  step_soft: variants('step_soft', 3, 0.8, 3),
  step_wood: variants('step_wood', 3, 0.7, 3),
  cloth: variants('cloth', 4, 0.5, 3),
  land_stone: variants('land_stone', 2, 0.8),
  land_roof: variants('land_roof', 2, 0.8),
  land_wood: variants('land_wood', 2, 0.8),
  grip: variants('grip', 3, 0.6),
  scrape: variants('scrape', 2, 0.5, 2),
  effort: variants('effort', 5, 0.5, 2),
  hurt: variants('hurt', 2, 0.8, 2),
  hurt_thud: variants('hurt_thud', 3, 0.8, 2),
  guard_hurt: variants('guard_hurt', 4, 0.4, 2),
  guard_pain: variants('guard_pain', 4, 0.45, 2),
  guard_die: variants('guard_die', 4, 0.5, 2),
  rattle: variants('rattle', 2, 0.3, 2),
  shout: variants('shout', 2, 0.6, 3),
  startle: variants('startle', 3, 0.5, 1),
  swing_khanjar: variants('swing_khanjar', 2, 0.5),
  swing_sword: variants('swing_sword', 3, 0.5),
  stab: variants('stab', 2, 0.8),
  body_fall: variants('body_fall', 2, 0.9),
  block: variants('block', 2, 0.7, 3),
  clang: variants('clang', 3, 0.5, 3),
  parry: variants('parry', 2, 0.7, 2),
  knife_draw: variants('knife_draw', 3, 0.5, 2),
  sword_draw: variants('sword_draw', 1, 0.6, 2),
  sword_sheath: variants('sword_sheath', 1, 0.6, 2),
  jingle: variants('jingle', 3, 0.5, 2),
  bow_draw: synthVariants('bow_draw', 1, 0.6, 3),
  arrow_loose: synthVariants('arrow_loose', 2, 0.6, 3),
  arrow_thud: synthVariants('arrow_thud', 2, 0.7, 4),
  arrow_whiz: synthVariants('arrow_whiz', 1, 0.5, 3),
  archer_warn: synthVariants('archer_warn', 1, 0.7, 2),
  knife_throw: synthVariants('knife_throw', 2, 0.55, 2),
  knife_stick: synthVariants('knife_stick', 2, 0.6, 2),
  stinger_complete: variants('stinger_complete', 1, 0.7, 1),
  stinger_failed: variants('stinger_failed', 1, 0.7, 1),
} as const satisfies Record<string, Bank>;

export type BankName = keyof typeof BANKS;

interface Tone { bank: BankName; rate: number; gain: number }

const FOOTSTEPS: Record<Surface, Tone> = {
  street: { bank: 'step_stone', rate: 1, gain: 1 },
  roof: { bank: 'step_soft', rate: 1.1, gain: 1 },
  plank: { bank: 'step_wood', rate: 1, gain: 1 },
  prop: { bank: 'step_wood', rate: 1.3, gain: 0.8 },
};

const LANDINGS: Record<Surface, BankName> = {
  street: 'land_stone',
  roof: 'land_roof',
  plank: 'land_wood',
  prop: 'land_wood',
};

export const footstepFor = (surface: Surface): Tone => FOOTSTEPS[surface];
export const landingFor = (surface: Surface): BankName => LANDINGS[surface];

export function swingFor(weapon: Weapon): BankName {
  return weapon === 'sword' ? 'swing_sword' : weapon === 'khanjar' ? 'swing_khanjar' : 'cloth';
}

export function drawFor(weapon: Weapon): BankName {
  return weapon === 'sword' ? 'sword_draw' : weapon === 'khanjar' ? 'knife_draw' : 'sword_sheath';
}
