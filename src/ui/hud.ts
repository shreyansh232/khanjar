// Heads-up display: objective, the guards' gaze meter, the blended badge, the strike prompt,
// and Arman's vigour (health) with the blade in hand.
import type { CombatView } from '../combat/director';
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
}

const BLADE_NAMES = { sword: 'Talwar', khanjar: 'Khanjar' } as const;
/** How long the vigour bar flashes after a blow, ms. */
const HURT_FLASH_MS = 350;

const OBJECTIVES: Partial<Record<MissionState, string>> = {
  stalk: 'Find Rai Mukund in the bazaar and strike him down unseen.',
  escape: 'Escape across the rooftops to the safehouse.',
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
  private readonly prompt = element('div', 'kh-prompt kh-hidden', '<span class="kh-key">E</span><span class="kh-key">X</span>Strike');
  private readonly vigour = element('div', 'kh-vigour');
  private readonly vigourFill = element('div', 'kh-vigour-fill');
  private readonly blade = element('div', 'kh-blade');
  private lastHealth = Infinity;
  private hurtTimer = 0;

  constructor() {
    loadTheme();
    const card = element('div', 'kh-objective', '<h2>Contract</h2>');
    card.append(this.objective);
    const bar = element('div', 'kh-gaze-bar');
    bar.append(this.gazeFill);
    this.gaze.append(this.gazeLabel, bar, this.blended);
    const vigourBar = element('div', 'kh-vigour-bar');
    vigourBar.append(this.vigourFill);
    this.vigour.append(element('div', 'kh-vigour-label', 'Arman'), vigourBar, this.blade);
    this.root.append(card, this.gaze, this.prompt, this.vigour);
    document.body.append(this.root);
  }

  update(m: HudModel): void {
    const objective = OBJECTIVES[m.state];
    this.root.classList.toggle('kh-hidden', !objective);
    if (!objective) return;
    this.objective.textContent = objective;
    const level = gazeLevel(m.detection, m.hunted);
    this.gaze.dataset.level = level;
    this.gazeLabel.textContent = GAZE_LABELS[level];
    this.gazeFill.style.width = `${Math.round(m.detection * 100)}%`;
    this.blended.classList.toggle('kh-hidden', !m.blended);
    this.prompt.classList.toggle('kh-hidden', !m.strikeReady);
    this.updateVigour(m.combat);
  }

  private updateVigour(c: CombatView): void {
    const share = Math.max(0, c.health / c.maxHealth);
    this.vigourFill.style.width = `${(share * 100).toFixed(1)}%`;
    this.vigour.dataset.low = String(share < 0.3);
    this.vigour.dataset.fight = String(c.inFight);
    if (c.health < this.lastHealth - 0.5) this.flashHurt();
    this.lastHealth = c.health;
    this.blade.innerHTML = `<span class="kh-key">Q</span>${BLADE_NAMES[c.weapon]}`;
  }

  private flashHurt(): void {
    this.vigour.classList.add('kh-hurt');
    window.clearTimeout(this.hurtTimer);
    this.hurtTimer = window.setTimeout(() => this.vigour.classList.remove('kh-hurt'), HURT_FLASH_MS);
  }
}
