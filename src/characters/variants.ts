// Pure description of how each role looks and moves. The factory turns a Variant into a mesh.
import type { AnimName, CharacterRole } from '../core/types';

export type OutfitId = 'male_peasant' | 'male_ranger' | 'female_peasant';
export type BodyId = 'male_body' | 'female_body';
export type HairId = 'hair_beard' | 'hair_parted' | 'hair_long';
export type Headwear = 'turban' | 'pagri' | 'grand_turban' | 'helmet';
export type Weapon = 'spear' | 'khanjar';

/** Clip names inside animations.glb. */
export type ClipName =
  | 'Idle_Loop' | 'Idle_Talking_Loop' | 'Idle_FoldArms_Loop' | 'Walk_Loop' | 'Walk_Formal_Loop'
  | 'Jog_Fwd_Loop' | 'Sprint_Loop' | 'Jump_Start' | 'Jump_Loop' | 'Death01' | 'Punch_Cross'
  | 'Sword_Attack' | 'ClimbUp_1m_RM' | 'Melee_Hook' | 'Melee_Hook_Rec' | 'Jump_Land' | 'Roll'
  | 'Hit_Chest' | 'Hit_Head' | 'Hit_Knockback' | 'Sword_Idle' | 'Sword_Block' | 'Sword_Regular_A'
  | 'Sword_Regular_B' | 'Sword_Regular_C' | 'Sword_Regular_Combo' | 'Punch_Jab' | 'Idle_Shield_Break'
  | 'Crouch_Idle_Loop' | 'Crouch_Fwd_Loop' | 'NinjaJump_Start' | 'NinjaJump_Idle_Loop' | 'NinjaJump_Land'
  | 'Walk_Fwd' | 'Jog_Slow_Fwd' | 'Walk_Back' | 'Jog_Back' | 'Walk_Left' | 'Walk_Right' | 'Jog_Left' | 'Jog_Right';

export interface Variant {
  readonly outfit: OutfitId;
  readonly body: BodyId;
  readonly hair: HairId | null;
  readonly cloth: number;
  readonly skin: number;
  readonly headwear: Headwear | null;
  readonly headwearColor: number;
  readonly weapon: Weapon | null;
  /** Carries a sheathed talwar at the left hip. */
  readonly talwar: boolean;
  /** Blade length of the talwar this character fights with, m (0: never draws one). */
  readonly swordLength: number;
  /** Width/depth multiplier on top of the height scale (1 = the model's own build). */
  readonly girth: number;
  /** Outfit pieces removed (hoods and bracers are not part of this world's look). */
  readonly hide: readonly string[];
  readonly height: number;
  readonly clips: Readonly<Record<AnimName, ClipName>>;
}

/** Saffron, indigo, madder red, off-white, turmeric, plus a muted green and a dusty rose. */
export const CIVILIAN_CLOTH = [0xe8892b, 0x34448a, 0xa3302a, 0xe9e2d0, 0xd9a52c, 0x5f7a4a, 0xc0767a] as const;
const SKIN_TONES = [0xffffff, 0xe6cbb4, 0xcfae95, 0xf2dccb] as const;
const ALWAYS_HIDDEN = ['Hood', 'Bracer'];

const BASE_CLIPS: Record<AnimName, ClipName> = {
  idle: 'Idle_Loop', walk: 'Walk_Loop', run: 'Sprint_Loop', jump: 'Jump_Start', fall: 'Jump_Loop',
  climb: 'ClimbUp_1m_RM', hang: 'Idle_Loop', roll: 'Roll', stab: 'Punch_Cross', die: 'Death01',
  guard: 'Sword_Idle', block: 'Sword_Block', slash1: 'Sword_Regular_A', slash2: 'Sword_Regular_B',
  slash3: 'Sword_Regular_C', jab: 'Punch_Jab', cross: 'Punch_Cross', heavy: 'Sword_Attack',
  counter: 'Sword_Regular_Combo', finisher: 'Sword_Regular_C', shove: 'Punch_Cross', hitChest: 'Hit_Chest',
  hitHead: 'Hit_Head', knockback: 'Hit_Knockback', stagger: 'Idle_Shield_Break', dodge: 'Roll',
  land: 'Jump_Land', kneel: 'Crouch_Idle_Loop', talk: 'Idle_Talking_Loop',
};

/** Small deterministic hash → [0, 1). */
export function rand(seed: number, salt: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

function pick<T>(list: readonly T[], seed: number, salt: number): T {
  return list[Math.floor(rand(seed, salt) * list.length)];
}

export function pickVariant(role: CharacterRole, seed: number): Variant {
  switch (role) {
    case 'player': return playerVariant();
    case 'guard': return guardVariant(seed);
    case 'brute': return bruteVariant(seed);
    case 'agile': return agileVariant(seed);
    case 'archer': return archerVariant(seed);
    case 'target': return targetVariant();
    case 'civilian': return civilianVariant(seed);
  }
}

function playerVariant(): Variant {
  return {
    outfit: 'male_ranger', body: 'male_body', hair: 'hair_beard', cloth: 0x4d5468, skin: SKIN_TONES[1],
    headwear: 'turban', headwearColor: 0x2a2730, weapon: 'khanjar', talwar: true, swordLength: 0.78, girth: 1,
    hide: [...ALWAYS_HIDDEN, 'Pauldron'], height: 1.76,
    clips: { ...BASE_CLIPS, run: 'Jog_Fwd_Loop', stab: 'Melee_Hook' },
  };
}

function guardVariant(seed: number): Variant {
  const ochre = rand(seed, 1) < 0.4;
  return {
    outfit: 'male_ranger', body: 'male_body', hair: 'hair_beard',
    cloth: ochre ? 0xc08a2e : 0xa8352a, skin: pick(SKIN_TONES, seed, 2),
    headwear: rand(seed, 3) < 0.5 ? 'helmet' : 'turban', headwearColor: ochre ? 0x8c2a22 : 0xd9a23a,
    weapon: 'spear', talwar: true, swordLength: 0.74, girth: 1, hide: ALWAYS_HIDDEN, height: 1.8,
    clips: { ...BASE_CLIPS, run: 'Jog_Fwd_Loop', stab: 'Sword_Attack' },
  };
}

/** The heavy: taller and broader, iron helmet, deep maroon quilted coat, a long blade; slow overhead blows. */
function bruteVariant(seed: number): Variant {
  return {
    ...guardVariant(seed), cloth: 0x5e1f1a, headwear: 'helmet', headwearColor: 0x5e1f1a,
    swordLength: 0.95, girth: 1.18, height: 1.95,
  };
}

/** The quick one: lighter build, indigo coat and turban, short blade; fast cuts and sidesteps. */
function agileVariant(seed: number): Variant {
  const base = guardVariant(seed);
  return {
    ...base, cloth: 0x2f4f7a, headwear: 'turban', headwearColor: 0xd9a23a,
    swordLength: 0.62, girth: 0.94, height: 1.74, clips: { ...base.clips, heavy: 'Sword_Regular_B' },
  };
}

/** The bowman: a lean olive coat and dark pagri, no spear; the bow and quiver are added by ai/archerGear.ts. */
function archerVariant(seed: number): Variant {
  const base = guardVariant(seed);
  return {
    ...base, cloth: 0x8a9c58, headwear: 'pagri', headwearColor: 0x2c2a26, weapon: null,
    swordLength: 0.6, girth: 0.96, height: 1.78,
  };
}

function targetVariant(): Variant {
  return {
    outfit: 'male_peasant', body: 'male_body', hair: 'hair_beard', cloth: 0xf6f1e4, skin: SKIN_TONES[3],
    headwear: 'grand_turban', headwearColor: 0xd8ac3a, weapon: null, talwar: true, swordLength: 0, girth: 1,
    hide: ALWAYS_HIDDEN, height: 1.78,
    clips: { ...BASE_CLIPS, walk: 'Walk_Formal_Loop', idle: 'Idle_FoldArms_Loop', run: 'Jog_Fwd_Loop' },
  };
}

function civilianVariant(seed: number): Variant {
  const female = rand(seed, 4) < 0.35;
  const cloth = pick(CIVILIAN_CLOTH, seed, 5);
  const idle = pick(['Idle_Loop', 'Idle_Talking_Loop', 'Idle_FoldArms_Loop'] as const, seed, 6);
  const covered = !female && rand(seed, 7) < 0.7;
  return {
    outfit: female ? 'female_peasant' : 'male_peasant', body: female ? 'female_body' : 'male_body',
    hair: female ? 'hair_long' : pick(['hair_beard', 'hair_parted'] as const, seed, 8),
    cloth, skin: pick(SKIN_TONES, seed, 9),
    headwear: covered ? 'pagri' : null, headwearColor: pick(CIVILIAN_CLOTH.filter((c) => c !== cloth), seed, 10),
    weapon: null, talwar: false, swordLength: 0, girth: 1, hide: ALWAYS_HIDDEN, height: female ? 1.64 : 1.7 + 0.04 * Math.floor(rand(seed, 11) * 3),
    clips: { ...BASE_CLIPS, idle, run: 'Jog_Fwd_Loop' },
  };
}

/** Stable cache key — characters sharing a key share geometry and materials. */
export function variantKey(v: Variant): string {
  return [v.outfit, v.hair, v.cloth, v.skin, v.headwear, v.headwearColor, v.weapon, v.talwar, v.swordLength, v.girth,
    v.hide.join('+'), v.height].join('|');
}
