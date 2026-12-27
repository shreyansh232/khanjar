// Pure description of how each role looks and moves. The factory turns a Variant into a mesh.
import type { AnimName, CharacterRole } from '../core/types';
import type { Palette } from './dye';

/** Everyone the game can cast. */
export const PERSON_IDS = [
  'arman', 'guard_mail', 'guard_quilt', 'brute', 'agile', 'archer', 'mukund', 'man_jama', 'man_dhoti', 'man_old', 'woman_ghagra', 'woman_peshwaz',
] as const;
export type PersonId = (typeof PERSON_IDS)[number];
export type Weapon = 'spear' | 'khanjar';

/** Clip names inside animations.glb. */
export type ClipName =
  | 'Idle_Loop' | 'Idle_Talking_Loop' | 'Idle_FoldArms_Loop' | 'Walk_Formal_Loop' | 'Jog_Fwd_Loop' | 'Sprint_Loop'
  | 'Walk_Fwd' | 'Jog_Slow_Fwd' | 'Walk_Back' | 'Jog_Back' | 'Walk_Left' | 'Walk_Right' | 'Jog_Left' | 'Jog_Right'
  | 'Jump_Start' | 'Jump_Loop' | 'Jump_Land' | 'Roll' | 'ClimbUp_1m_RM' | 'Death01' | 'Hit_Chest' | 'Hit_Head'
  | 'Hit_Knockback' | 'Sword_Idle' | 'Sword_Block' | 'Idle_Shield_Break' | 'Punch_Jab' | 'Punch_Cross'
  | 'Cut_A' | 'Cut_B' | 'Cut_C' | 'Cut_Overhead' | 'Counter_Cut' | 'Stab_Hook' | 'Crouch_Idle_Loop' | 'Crouch_Fwd_Loop'
  | 'Hang_Loop' | 'Hang_Free_Loop' | 'Reach_Up_R' | 'Reach_Up_L' | 'Reach_Down_R' | 'Reach_Down_L' | 'Mantle' | 'Lower_Over'
  | 'Shimmy_R' | 'Shimmy_L' | 'Shimmy_Free_R' | 'Shimmy_Free_L'
  | 'Start_Run' | 'Stop_Run' | 'Stop_Run_Mirrored' | 'Stop_Sprint' | 'Stop_Sprint_Mirrored' | 'Stop_Walk' | 'Stop_Walk_Mirrored'
  | 'Vault_R' | 'Vault_L' | 'Vault_Hand_R' | 'Vault_Hand_L' | 'Roll_Shoulder'
  | 'Sneak_Idle' | 'Sneak_Fwd'
  | 'Fight_Stance' | 'Fight_Gather' | 'Fight_Gather_Back';

export interface Variant {
  readonly person: PersonId;
  /** Colour of each piece of the outfit; pieces left out keep their undyed colour. */
  readonly dyes: Palette;
  /** Multiplied over the painted skin: white leaves it as it is. */
  readonly skin: number;
  readonly weapon: Weapon | null;
  /** Has a dhal slung on his back. */
  readonly shield: boolean;
  /** Carries a sheathed talwar at the left hip. */
  readonly talwar: boolean;
  /** Blade length of the talwar this character fights with, m (0: never draws one). */
  readonly swordLength: number;
  /** Width/depth multiplier on top of the height scale (1 = the model's own build). */
  readonly girth: number;
  readonly height: number;
  readonly clips: Readonly<Record<AnimName, ClipName>>;
  /** How fast he shifts about on guard, as a share of another man's; missing: as they do. */
  readonly stancePace?: number;
  /** Wears a tall plume on his turban: a man of rank, known across a yard. */
  readonly plume?: boolean;
}

/** Period dyes: saffron, indigo, madder, undyed cotton, turmeric, henna green, safflower rose, lac purple, walnut. */
export const CIVILIAN_CLOTH = [0xb8702c, 0x2c3c66, 0x8a2f26, 0xd6ccb4, 0xb98f3a, 0x55683f, 0xa9605c, 0x5a3350, 0x6b4a34] as const;
/** Arman's own colours: night blue, madder and gold. Nobody else wears them, so the player never loses himself in a crowd. */
export const ARMAN_DYES = {
  main: 0x1f2436, second: 0x272d42, pale: 0xc4bba2, sash: 0x7a271c, turban: 0x242a3e, trim: 0x9a7848, leather: 0x46301f,
} as const satisfies Palette;
const SKIN_TONES = [0xffffff, 0xe2d2c4, 0xc4aa96, 0xf6e6d6] as const;

const BASE_CLIPS: Record<AnimName, ClipName> = {
  idle: 'Idle_Loop', walk: 'Walk_Fwd', run: 'Jog_Fwd_Loop', jump: 'Jump_Start', fall: 'Jump_Loop',
  climb: 'ClimbUp_1m_RM', hang: 'Hang_Loop', hangFree: 'Hang_Free_Loop', reachUpR: 'Reach_Up_R', reachUpL: 'Reach_Up_L', mantle: 'Mantle', lowerOver: 'Lower_Over',
  reachDownR: 'Reach_Down_R', reachDownL: 'Reach_Down_L',
  shimmyR: 'Shimmy_R', shimmyL: 'Shimmy_L', shimmyFreeR: 'Shimmy_Free_R', shimmyFreeL: 'Shimmy_Free_L',
  roll: 'Roll_Shoulder', stab: 'Stab_Hook', die: 'Death01',
  guard: 'Sword_Idle', block: 'Sword_Block', slash1: 'Cut_A', slash2: 'Cut_B', slash3: 'Cut_C',
  jab: 'Punch_Jab', cross: 'Punch_Cross', heavy: 'Cut_Overhead', answer: 'Cut_B', counter: 'Counter_Cut', finisher: 'Cut_C',
  shove: 'Punch_Cross', hitChest: 'Hit_Chest', hitHead: 'Hit_Head', knockback: 'Hit_Knockback',
  stagger: 'Idle_Shield_Break', dodge: 'Roll', land: 'Jump_Land', kneel: 'Crouch_Idle_Loop', talk: 'Idle_Talking_Loop',
  startRun: 'Start_Run', stopRun: 'Stop_Run', stopRunMirrored: 'Stop_Run_Mirrored', stopSprint: 'Stop_Sprint',
  stopSprintMirrored: 'Stop_Sprint_Mirrored', stopWalk: 'Stop_Walk', stopWalkMirrored: 'Stop_Walk_Mirrored',
  sneak: 'Sneak_Idle',
  vaultR: 'Vault_R', vaultL: 'Vault_L', vaultHandR: 'Vault_Hand_R', vaultHandL: 'Vault_Hand_L',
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
    case 'captain': return captainVariant(seed);
    case 'agile': return agileVariant(seed);
    case 'archer': return archerVariant(seed);
    case 'target': return targetVariant();
    case 'civilian': return civilianVariant(seed);
  }
}

function playerVariant(): Variant {
  return {
    person: 'arman', dyes: ARMAN_DYES, skin: SKIN_TONES[0], weapon: 'khanjar', shield: false, talwar: true, swordLength: 0.78, girth: 1, height: 1.78,
    clips: BASE_CLIPS,
  };
}

/** The fort's own men: madder coats, or ochre ones for the second watch; half in mail and plate, half in quilting. */
function guardVariant(seed: number): Variant {
  const ochre = rand(seed, 1) < 0.4;
  const mailed = rand(seed, 3) < 0.5;
  return {
    person: mailed ? 'guard_mail' : 'guard_quilt',
    dyes: ochre
      ? { main: 0x9c6d28, second: 0x6e2a20, sash: 0x5e1f1a, turban: 0x7e2a20, trim: 0xb98a3e, legs: 0xb8ab90 }
      : { main: 0x7e2820, second: 0x3a2a26, sash: 0xa67a30, turban: 0xb07f34, trim: 0xb98a3e, legs: 0x4a3a30 },
    skin: pick(SKIN_TONES, seed, 2), weapon: 'spear', shield: mailed, talwar: true, swordLength: 0.74, girth: 1, height: 1.8,
    clips: { ...BASE_CLIPS, stab: 'Cut_Overhead' },
  };
}

/** The heavy: taller and broader, mail and mirror plates over deep maroon, a long blade; slow overhead blows. */
function bruteVariant(seed: number): Variant {
  return {
    ...guardVariant(seed), person: 'brute', shield: true, dyes: { main: 0x4a1714, second: 0x2a1c1a, sash: 0x1f1a1c, turban: 0x4a1714, trim: 0xc09a4a },
    swordLength: 0.95, girth: 1.12, height: 1.95, stancePace: 0.6,
  };
}

/**
 * Zorawar, captain of the gate: the heavy grown a head taller, in black with gilt plates and a vermilion plume, so that
 * nobody takes him for one more of the garrison.
 */
function captainVariant(seed: number): Variant {
  return {
    ...bruteVariant(seed), height: 2.06, girth: 1.2, plume: true,
    dyes: { main: 0x17141a, second: 0x7d1a12, sash: 0xc23b1f, turban: 0xece3cc, trim: 0xf0c25a, steel: 0xe2bd62, mail: 0xa8843c },
  };
}

/** The quick one: lean, in a short sky-blue coat and trailing turban, short blade; fast cuts and sidesteps. */
function agileVariant(seed: number): Variant {
  const base = guardVariant(seed);
  return {
    ...base, person: 'agile', shield: false, dyes: { main: 0x3a6076, second: 0x2a3e4c, sash: 0xb07f34, turban: 0xb07f34, trim: 0xd0b070 },
    swordLength: 0.62, girth: 0.95, height: 1.74, clips: { ...base.clips, heavy: 'Cut_B' },
  };
}

/** The bowman: a lean olive coat and dark turban, no spear; the bow and quiver are added by ai/archerGear.ts. */
function archerVariant(seed: number): Variant {
  return {
    ...guardVariant(seed), person: 'archer', shield: false, dyes: { main: 0x5e6a3a, second: 0x3c3a28, sash: 0x8a5a2a, turban: 0x2e2a26, trim: 0x9a7a40 },
    weapon: null, swordLength: 0.6, girth: 0.96, height: 1.78,
  };
}

function targetVariant(): Variant {
  return {
    person: 'mukund', dyes: { main: 0xe9e2cf, second: 0x7a1f28, pale: 0xe4dcc6, sash: 0xb98a3a, turban: 0xefe6d0, trim: 0xd2a24a },
    skin: SKIN_TONES[3], weapon: null, shield: false, talwar: true, swordLength: 0, girth: 1, height: 1.76,
    clips: { ...BASE_CLIPS, walk: 'Walk_Formal_Loop', idle: 'Idle_FoldArms_Loop' },
  };
}

const IDLES = ['Idle_Loop', 'Idle_Talking_Loop', 'Idle_FoldArms_Loop'] as const;
/** Not the folded arms: that stance is so wide that it throws a long skirt open. */
const FEMALE_IDLES = ['Idle_Loop', 'Idle_Talking_Loop'] as const;
const INDIGO = CIVILIAN_CLOTH[1];
/** Sashes that would make a man in indigo look like Arman from behind. */
const REDS: readonly number[] = [CIVILIAN_CLOTH[2], CIVILIAN_CLOTH[6]];

/** An old man's beard and brows, not quite white. */
const GREY = 0xb9b1a6;

function civilianVariant(seed: number): Variant {
  const female = rand(seed, 4) < 0.35;
  const cloth = pick(CIVILIAN_CLOTH, seed, 5);
  const other = pick(CIVILIAN_CLOTH.filter((c) => c !== cloth), seed, 10);
  const person: PersonId = female ? pick(['woman_ghagra', 'woman_peshwaz'] as const, seed, 8) : pick(['man_jama', 'man_dhoti', 'man_jama', 'man_old'] as const, seed, 8);
  const sashes = cloth === INDIGO || other === INDIGO ? CIVILIAN_CLOTH.filter((c) => !REDS.includes(c)) : CIVILIAN_CLOTH;
  return {
    person, dyes: { main: cloth, second: other, sash: pick(sashes, seed, 13), turban: other, trim: 0xb08a48, ...(person === 'man_old' && { hair: GREY }) },
    skin: pick(SKIN_TONES, seed, 9), weapon: null, shield: false, talwar: false, swordLength: 0, girth: 1,
    height: female ? 1.6 : 1.68 + 0.04 * Math.floor(rand(seed, 11) * 3),
    clips: { ...BASE_CLIPS, idle: pick(female ? FEMALE_IDLES : IDLES, seed, 6) },
  };
}

/** Stable cache key — characters sharing a key share geometry and materials. */
export function variantKey(v: Variant): string {
  return [v.person, Object.entries(v.dyes).flat().join(), v.skin, v.weapon, v.talwar, v.swordLength, v.girth, v.height, v.plume].join('|');
}
