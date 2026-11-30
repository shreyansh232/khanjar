// Heads-up display: objective, the guards' gaze meter, the blended badge, the strike prompt,
// and Arman's vigour (health) with the blade in hand.
import type { CombatView } from '../combat/director';
import { RANGED } from '../combat/tuning';
import type { MissionState } from '../core/types';
import { element, loadTheme } from './theme';

export interface HudModel {
  state: MissionState;
  /** 0..1 for the most alert guard. */
  detection: number;
  /** Any guard actively hunting the player. */
  hunted: boolean;
  blended: boolean;
  strikeReady: boolean;
  combat: CombatView;
  /** Inside the fort's restricted ground. */
  restricted: boolean;
  /** What E would do here (a key to lift, a door to unlock), or null. */
  action: string | null;
}

const BLADE_NAMES = { sword: 'Talwar', khanjar: 'Khanjar' } as const;
/** How long the vigour bar flashes after a blow, ms. */
const HURT_FLASH_MS = 350;

const OBJECTIVES: Partial<Record<MissionState, string>> = {
  stalk: 'Rai Mukund is inside the qila. Find a way in and strike him down unseen.',
  escape: 'The fort is roused. Get out and reach the safehouse roof.',
};

type GazeLevel = 'unseen' | 'watched' | 'hunted';
const GAZE_LABELS: Record<GazeLevel, string> = { unseen: 'Unseen', watched: 'Watched', hunted: 'Hunted' };

export function gazeLevel(detection: number, hunted: boolean): GazeLevel {
  if (hunted) return 'hunted';
  return detection > 0.02 ? 'watched' : 'unseen';
}

export class Hud {
  private readonly root = element('div', 'kh-layer kh-hud kh-hidden');
  private readonly objective = element('p', '');
  private readonly gaze = element('div', 'kh-gaze');
  private readonly gazeLabel = element('div', 'kh-gaze-label');
  private readonly gazeFill = element('div', 'kh-gaze-fill');
  private readonly blended = element('div', 'kh-badge kh-hidden', 'Blended');
  private readonly restricted = element('div', 'kh-badge kh-restricted kh-hidden', 'Restricted');
  private readonly action = element('div', 'kh-prompt kh-action kh-hidden');
  private readonly prompt = element('div', 'kh-prompt kh-hidden', '<span class="kh-key">E</span><span class="kh-key">X</span>Strike');
  private readonly vigour = element('div', 'kh-vigour');
  private readonly vigourFill = element('div', 'kh-vigour-fill');
  private readonly blade = element('div', 'kh-blade');
  private readonly knives = element('div', 'kh-knives', '<span class="kh-key">T</span>');
  private readonly pips: HTMLElement[] = [];
  private lastHealth = Infinity;
  private hurtTimer = 0;
  /** What each DOM write last set; the HUD touches the DOM only when a value changes. */
  private readonly shown = new Map<string, string | boolean>();

  constructor() {
    loadTheme();
    const card = element('div', 'kh-objective', '<h2>Contract</h2>');
    card.append(this.objective);
    const bar = element('div', 'kh-gaze-bar');
    bar.append(this.gazeFill);
    this.gaze.append(this.gazeLabel, bar, this.blended, this.restricted);
    const vigourBar = element('div', 'kh-vigour-bar');
    vigourBar.append(this.vigourFill);
    for (let i = 0; i < RANGED.knife.max; i++) this.pips.push(element('i', 'kh-pip'));
    this.knives.append(...this.pips);
    this.knives.title = 'Throwing knives';
    this.vigour.append(element('div', 'kh-vigour-label', 'Arman'), vigourBar, this.blade, this.knives);
    this.root.append(card, this.gaze, this.action, this.prompt, this.vigour);
    document.body.append(this.root);
  }

  /** True when `value` differs from what `key` last showed (and remembers it). */
  private changed(key: string, value: string | boolean): boolean {
    if (this.shown.get(key) === value) return false;
    this.shown.set(key, value);
    return true;
  }

  update(m: HudModel): void {
    const objective = OBJECTIVES[m.state];
    if (this.changed('visible', !!objective)) this.root.classList.toggle('kh-hidden', !objective);
    if (!objective) return;
    if (this.changed('objective', objective)) this.objective.textContent = objective;
    const level = gazeLevel(m.detection, m.hunted);
    if (this.changed('gaze', level)) {
      this.gaze.dataset.level = level;
      this.gazeLabel.textContent = GAZE_LABELS[level];
    }
    const width = `${Math.round(m.detection * 100)}%`;
    if (this.changed('width', width)) this.gazeFill.style.width = width;
    if (this.changed('blended', m.blended)) this.blended.classList.toggle('kh-hidden', !m.blended);
    if (this.changed('restricted', m.restricted)) this.restricted.classList.toggle('kh-hidden', !m.restricted);
    const action = m.action ?? '';
    if (this.changed('action', action)) {
      this.action.classList.toggle('kh-hidden', !m.action);
      this.action.innerHTML = m.action ? `<span class="kh-key">E</span>${m.action}` : '';
    }
    if (this.changed('prompt', m.strikeReady && !m.action)) this.prompt.classList.toggle('kh-hidden', !m.strikeReady);
    this.updateVigour(m.combat);
  }

  private updateVigour(c: CombatView): void {
    const share = Math.max(0, c.health / c.maxHealth);
    const fill = `${(share * 100).toFixed(1)}%`;
    if (this.changed('fill', fill)) this.vigourFill.style.width = fill;
    const low = String(share < 0.3);
    if (this.changed('low', low)) this.vigour.dataset.low = low;
    const fight = String(c.inFight);
    if (this.changed('fight', fight)) this.vigour.dataset.fight = fight;
    if (c.health < this.lastHealth - 0.5) this.flashHurt();
    this.lastHealth = c.health;
    const blade = BLADE_NAMES[c.weapon];
    if (this.changed('blade', blade)) this.blade.innerHTML = `<span class="kh-key">Q</span>${blade}`;
    const { knives } = c.ranged;
    if (this.changed('knives', String(knives))) {
      this.pips.forEach((pip, i) => pip.classList.toggle('kh-spent', i >= knives));
      this.knives.dataset.count = String(knives);
    }
  }

  private flashHurt(): void {
    this.vigour.classList.add('kh-hurt');
    window.clearTimeout(this.hurtTimer);
    this.hurtTimer = window.setTimeout(() => this.vigour.classList.remove('kh-hurt'), HURT_FLASH_MS);
  }
}
