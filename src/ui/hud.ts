// Heads-up display: objective, the guards' gaze meter, the blended badge, the strike prompt,
// and Arman's vigour (health) with the blade in hand.
import type { CombatView } from '../combat/director';
import { RANGED } from '../combat/tuning';
import { type AlertReason, events } from '../core/events';
import type { MissionState } from '../core/types';
import { LostMeter, type LostModel } from './lostMeter';
import { element } from './theme';

export interface HudModel {
  state: MissionState;
  /** The current step of the contract; the state's own line when absent. */
  objective?: string;
  /** 0..1 for the most alert guard. */
  detection: number;
  /** Any guard actively hunting the player. */
  hunted: boolean;
  blended: boolean;
  creeping: boolean;
  strikeReady: boolean;
  combat: CombatView;
  /** Inside the fort's restricted ground. */
  restricted: boolean;
  /** What E would do here (a key to lift, a door to unlock), or null. */
  action: string | null;
  /** Optional objectives finished so far, listed under the contract. */
  notes: readonly string[];
  /**
   * Under a porter's load: whether he passes, what is amiss (with the share left of the time to put it right), and for a
   * while what drops it.
   */
  load: { porter: boolean; warning: { text: string; left: number | null } | null; hint: string | null } | null;
  /** How near he is to having lost the hunt, while there is one. */
  lost: LostModel | null;
  /** The controller was used last: prompts show its buttons. */
  pad: boolean;
}

/** The button for each prompt, on the keys and on a controller. */
const GLYPHS = { strike: ['E', 'X'], blade: ['Q', 'Y'], knife: ['T', 'RB'] } as const;
const glyph = (of: keyof typeof GLYPHS, pad: boolean): string => `<span class="kh-key">${GLYPHS[of][Number(pad)]}</span>`;

const BLADE_NAMES = { sword: 'Talwar', khanjar: 'Khanjar' } as const;
/** How long the vigour bar flashes after a blow, ms. */
const HURT_FLASH_MS = 350;
/** How long a toast stays up, ms. */
const TOAST_MS = 3600;

const OBJECTIVES: Partial<Record<MissionState, string>> = {
  stalk: 'Rai Mukund is inside the qila. Find a way in and strike him down unseen.',
  escape: 'The fort is roused. Get out and reach the safehouse roof.',
};

/** Why the hunt began, in a line. */
const REASONS: Record<AlertReason | 'body', string> = {
  seen: 'You were recognised',
  running: 'Spotted: a running man draws the eye',
  roof: 'Spotted on the rooftops',
  climbing: 'Spotted climbing',
  trespassing: 'Spotted on forbidden ground',
  killing: 'Seen at the killing',
  body: 'A body has been found',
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
  private readonly lost = new LostMeter();
  private readonly blended = element('div', 'kh-badge kh-hidden', 'Blended');
  private readonly creeping = element('div', 'kh-badge kh-hidden', 'Creeping · harder to see');
  private readonly restricted = element('div', 'kh-badge kh-restricted kh-hidden', 'Restricted');
  private readonly porter = element('div', 'kh-badge kh-porter kh-hidden', 'Porter');
  private readonly porterHint = element('div', 'kh-porter-hint kh-hidden');
  private readonly warning = element('div', 'kh-warning kh-hidden');
  private readonly warningText = element('span', '');
  private readonly warningTime = element('i', '');
  private readonly action = element('div', 'kh-prompt kh-action kh-hidden');
  private readonly toastEl = element('div', 'kh-toast kh-hidden');
  private readonly notes = element('ul', 'kh-notes');
  private toastTimer = 0;
  private readonly prompt = element('div', 'kh-prompt kh-hidden');
  private readonly vigour = element('div', 'kh-vigour');
  private readonly vigourFill = element('div', 'kh-vigour-fill');
  private readonly blade = element('div', 'kh-blade');
  private readonly knives = element('div', 'kh-knives');
  private readonly knifeKey = element('span', '');
  private readonly pips: HTMLElement[] = [];
  /** A hunt was on last frame: its cause has been told. */
  private hunted = false;
  private lastHealth = Infinity;
  private hurtTimer = 0;
  /** What each DOM write last set; the HUD touches the DOM only when a value changes. */
  private readonly shown = new Map<string, string | boolean>();

  constructor() {
    const card = element('div', 'kh-objective', '<h2>Contract</h2>');
    card.append(this.objective, this.notes);
    const bar = element('div', 'kh-gaze-bar');
    bar.append(this.gazeFill);
    this.warning.append(this.warningText, this.warningTime);
    this.gaze.append(this.gazeLabel, bar, this.lost.root, this.blended, this.creeping, this.restricted, this.porter, this.porterHint, this.warning);
    const vigourBar = element('div', 'kh-vigour-bar');
    vigourBar.append(this.vigourFill);
    for (let i = 0; i < RANGED.knife.max; i++) this.pips.push(element('i', 'kh-pip'));
    this.knives.append(this.knifeKey, ...this.pips);
    this.knives.title = 'Throwing knives';
    this.vigour.append(element('div', 'kh-vigour-label', 'Arman'), vigourBar, this.blade, this.knives);
    this.root.append(card, this.toastEl, this.gaze, this.action, this.prompt, this.vigour);
    document.body.append(this.root);
    events.on('alert', ({ cause, reason }) => this.explain(reason ?? (cause === 'body' ? 'body' : undefined)));
  }

  /** True when `value` differs from what `key` last showed (and remembers it). */
  private changed(key: string, value: string | boolean): boolean {
    if (this.shown.get(key) === value) return false;
    this.shown.set(key, value);
    return true;
  }

  update(m: HudModel): void {
    this.hunted = m.hunted;
    const objective = OBJECTIVES[m.state] && (m.objective ?? OBJECTIVES[m.state]);
    if (this.changed('visible', !!objective)) this.root.classList.toggle('kh-hidden', !objective);
    if (!objective) return;
    if (this.changed('objective', objective)) this.objective.textContent = objective;
    const notes = m.notes.join('|');
    if (this.changed('notes', notes)) this.notes.replaceChildren(...m.notes.map((n) => element('li', '', n)));
    const level = gazeLevel(m.detection, m.hunted);
    if (this.changed('gaze', level)) {
      this.gaze.dataset.level = level;
      this.gazeLabel.textContent = GAZE_LABELS[level];
    }
    const width = `${Math.round(m.detection * 100)}%`;
    if (this.changed('width', width)) this.gazeFill.style.width = width;
    this.lost.show(m.lost);
    if (this.changed('blended', m.blended)) this.blended.classList.toggle('kh-hidden', !m.blended);
    if (this.changed('creeping', m.creeping)) this.creeping.classList.toggle('kh-hidden', !m.creeping);
    if (this.changed('restricted', m.restricted)) this.restricted.classList.toggle('kh-hidden', !m.restricted);
    this.updateLoad(m.load);
    const action = m.action ? `${glyph('strike', m.pad)}${m.action}` : '';
    if (this.changed('action', action)) {
      this.action.classList.toggle('kh-hidden', !m.action);
      this.action.innerHTML = action;
    }
    if (this.changed('device', m.pad)) {
      this.prompt.innerHTML = `${glyph('strike', m.pad)}Strike`;
      this.knifeKey.innerHTML = glyph('knife', m.pad);
    }
    if (this.changed('prompt', m.strikeReady && !m.action)) this.prompt.classList.toggle('kh-hidden', !m.strikeReady);
    this.updateVigour(m.combat, m.pad);
  }

  private updateLoad(load: HudModel['load']): void {
    const porter = load?.porter ?? false;
    if (this.changed('porter', porter)) this.porter.classList.toggle('kh-hidden', !porter);
    const hint = load?.hint ?? '';
    if (this.changed('porterHint', hint)) {
      this.porterHint.classList.toggle('kh-hidden', !hint);
      this.porterHint.textContent = hint;
    }
    const warning = load?.warning ?? null;
    const text = warning?.text ?? '';
    if (this.changed('warning', text)) {
      this.warning.classList.toggle('kh-hidden', !text);
      this.warningText.textContent = text;
    }
    const left = warning?.left ?? null;
    const width = left === null ? '' : `${Math.round(left * 100)}%`;
    if (this.changed('warningTime', width)) {
      this.warningTime.classList.toggle('kh-hidden', !width);
      this.warningTime.style.width = width;
    }
  }

  private updateVigour(c: CombatView, pad: boolean): void {
    const share = Math.max(0, c.health / c.maxHealth);
    const fill = `${(share * 100).toFixed(1)}%`;
    if (this.changed('fill', fill)) this.vigourFill.style.width = fill;
    const low = String(share < 0.3);
    if (this.changed('low', low)) this.vigour.dataset.low = low;
    const fight = String(c.inFight);
    if (this.changed('fight', fight)) this.vigour.dataset.fight = fight;
    if (c.health < this.lastHealth - 0.5) this.flashHurt();
    this.lastHealth = c.health;
    const blade = `${glyph('blade', pad)}${BLADE_NAMES[c.weapon]}`;
    if (this.changed('blade', blade)) this.blade.innerHTML = blade;
    const { knives } = c.ranged;
    if (this.changed('knives', String(knives))) {
      this.pips.forEach((pip, i) => pip.classList.toggle('kh-spent', i >= knives));
      this.knives.dataset.count = String(knives);
    }
  }

  /** One line when a hunt starts, not one for every man who joins it. */
  private explain(reason: keyof typeof REASONS | undefined): void {
    if (reason && !this.hunted) this.toast(REASONS[reason]);
  }

  /** A short line of feedback in the manuscript style (a key lifted, a door unbarred), shown for a few seconds. */
  toast(text: string): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.remove('kh-hidden');
    this.toastEl.classList.remove('kh-toast-in');
    void this.toastEl.offsetWidth; // restart the animation
    this.toastEl.classList.add('kh-toast-in');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.add('kh-hidden'), TOAST_MS);
  }

  private flashHurt(): void {
    this.vigour.classList.add('kh-hurt');
    window.clearTimeout(this.hurtTimer);
    this.hurtTimer = window.setTimeout(() => this.vigour.classList.remove('kh-hurt'), HURT_FLASH_MS);
  }
}
