// "Lose them": the bar under the guards' gaze. It fills while nobody can see him, empties when somebody does, and says
// which in words.
import { element } from './theme';
import './lostMeter.css';

export interface LostModel {
  /** 0 to 1: how near he is to having lost them. */
  readonly share: number;
  readonly seen: boolean;
}

type Phase = 'seen' | 'losing' | 'lost';
const WORDS: Record<Phase, string> = { seen: 'They can see you', losing: 'Out of sight · losing them', lost: 'Lost them · go home' };

export class LostMeter {
  readonly root = element('div', 'kh-lost kh-hidden');
  private readonly words = element('div', 'kh-gaze-label');
  private readonly fill = element('div', 'kh-lost-fill');
  private phase: Phase | null = null;
  private width = -1;

  constructor() {
    const bar = element('div', 'kh-lost-bar');
    bar.append(this.fill);
    this.root.append(this.words, bar);
  }

  show(model: LostModel | null): void {
    const phase = model === null ? null : model.seen ? 'seen' : model.share >= 1 ? 'lost' : 'losing';
    if (phase !== this.phase) {
      this.phase = phase;
      this.root.classList.toggle('kh-hidden', !phase);
      if (phase) {
        this.root.dataset.phase = phase;
        this.words.textContent = WORDS[phase];
      }
    }
    const width = Math.round((model?.share ?? 0) * 100);
    if (width === this.width) return;
    this.width = width;
    this.fill.style.width = `${width}%`;
  }
}
