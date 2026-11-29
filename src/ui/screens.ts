// Full-screen folios: the title page and the two endings.
import { element, loadTheme } from './theme';

const ORNAMENT = '<div class="kh-rule"><span>&#10022;</span></div>';

const CONTROLS: ReadonlyArray<readonly [key: string, action: string]> = [
  ['WASD', 'Move'], ['Mouse', 'Look'], ['Shift', 'Run'],
  ['Shift + Space', 'Free-run'], ['Space', 'Jump · climb · dodge'], ['E / LMB', 'Strike'],
  ['F / RMB', 'Block'], ['F + E', 'Counter'], ['G', 'Break a guard'],
  ['Q', 'Khanjar ↔ talwar'], ['C', 'Let go'], ['R', 'Restart'],
];

const PAD_HINT = 'Controller: left stick move · right stick look · RT run · A jump/climb/dodge · X strike · LB block · '
  + 'B break guard · Y switch blade · View restart';

const TITLE_HTML = `
  <h1 class="kh-title">Khanjar</h1>
  <p class="kh-sub">Agra, 1656</p>
  ${ORNAMENT}
  <p class="kh-premise">Your father was murdered by men who smile at court. The first of them,
  the marble contractor <em>Rai Mukund</em>, walks the bazaar today. Shadow him through the crowd,
  strike unseen, and vanish across the rooftops to the safehouse.</p>
  <div class="kh-controls">${CONTROLS.map(([k, a]) => `<div><span class="kh-key">${k}</span>${a}</div>`).join('')}</div>
  <p class="kh-hint">${PAD_HINT}</p>
  <button class="kh-button" id="start" type="button">Begin</button>`;

const ENDINGS = {
  complete: {
    title: 'Contract Complete',
    text: 'Rai Mukund will lay no more marble. One name is struck from the list — the others will hear of it by nightfall.',
  },
  failed: {
    title: 'Fallen',
    text: 'The kotwal’s men cut you down in the dust of the bazaar. Your father’s killers sleep soundly tonight.',
  },
} as const;

export type Ending = keyof typeof ENDINGS;

export class TitleScreen {
  private readonly root = element('div', 'kh-screen');

  constructor(private readonly onBegin: () => void) {
    loadTheme();
    const folio = element('div', 'kh-folio', TITLE_HTML);
    this.root.append(folio);
    folio.querySelector('#start')?.addEventListener('click', () => this.begin());
    document.body.append(this.root);
  }

  /** Closes the title page and starts the contract (Begin button, Enter, or the pad's A / Menu). */
  begin(): void {
    this.root.remove();
    this.onBegin();
  }
}

export class EndScreen {
  private readonly root = element('div', 'kh-screen kh-hidden');
  private readonly heading = element('h1', 'kh-end-title');
  private readonly text = element('p', 'kh-end-text');

  constructor(onRestart: () => void) {
    loadTheme();
    const folio = element('div', 'kh-folio');
    const button = element('button', 'kh-button', 'Restart');
    button.id = 'restart';
    button.setAttribute('type', 'button');
    button.addEventListener('click', onRestart);
    folio.append(this.heading, element('div', '', ORNAMENT), this.text, button, element('p', 'kh-hint', 'or press R · A on a controller'));
    this.root.append(folio);
    document.body.append(this.root);
  }

  show(ending: Ending): void {
    this.heading.textContent = ENDINGS[ending].title;
    this.heading.classList.toggle('kh-failed', ending === 'failed');
    this.text.textContent = ENDINGS[ending].text;
    this.root.dataset.ending = ending;
    this.root.classList.remove('kh-hidden');
  }

  hide(): void {
    this.root.classList.add('kh-hidden');
  }
}
