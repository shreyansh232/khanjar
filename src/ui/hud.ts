// Heads-up display: objective, the guards' gaze meter, the blended badge, the strike prompt.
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
}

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

  constructor() {
    loadTheme();
    const card = element('div', 'kh-objective', '<h2>Contract</h2>');
    card.append(this.objective);
    const bar = element('div', 'kh-gaze-bar');
    bar.append(this.gazeFill);
    this.gaze.append(this.gazeLabel, bar, this.blended);
    this.root.append(card, this.gaze, this.prompt);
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
  }
}
