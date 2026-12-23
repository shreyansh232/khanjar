// What a blow is made of. Every hit is layered from separate recordings (the weight of it, the blade going in, cloth,
// mail, bone), so a dagger in a sentry's coat and a talwar on a mailed brute are different sounds. Pure: no Web Audio.
import type { Archetype, Weapon } from '../core/events';
import type { BankName } from './banks';

export interface Layer { bank: BankName; gain: number; rate?: number; delay?: number }

export interface Blow { weapon: Weapon; damage: number; lethal: boolean; onPlayer: boolean; archetype: Archetype | null }

/** Damage at which a blow counts as heavy: it carries weight, and draws a cry of pain where a light one draws a grunt. */
export const HEAVY_BLOW = 30;
/** Damage that sounds as heavy as anything gets. */
const HEAVIEST = 70;

/** 0..1: how much weight is behind a blow. */
export function heft({ damage, lethal }: Pick<Blow, 'damage' | 'lethal'>): number {
  return lethal ? 1 : Math.min(1, Math.max(0.25, damage / HEAVIEST));
}

export function impactLayers(blow: Blow): Layer[] {
  const weight = heft(blow);
  const layers: Layer[] = [{ bank: 'hit_body', gain: 0.6 + 0.4 * weight, rate: 1.12 - 0.24 * weight }];
  if (blow.weapon === 'fists') return [...layers, { bank: 'cloth', gain: 0.5 }];
  const mailed = blow.archetype === 'brute';
  layers.push({ bank: 'hit_cut', gain: mailed ? 0.5 : 0.65 + 0.35 * weight, rate: blow.weapon === 'khanjar' ? 1.1 : 0.95 });
  layers.push(mailed ? { bank: 'hit_mail', gain: 0.9 } : { bank: 'hit_cloth', gain: 0.6, delay: 0.01 });
  // Bone only under the talwar, and only when the blow is meant to end things; not when it is the player's own.
  if (blow.weapon === 'sword' && blow.lethal && !blow.onPlayer) layers.push({ bank: 'hit_bone', gain: 0.8, delay: 0.015 });
  return layers;
}
