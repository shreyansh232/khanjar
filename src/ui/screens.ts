// Full-screen folios: the title page and the two endings.
import { element, loadTheme } from './theme';
import './screens.css';

const ORNAMENT = '<div class="kh-rule"><span>&#10022;</span></div>';

const CONTROLS: ReadonlyArray<readonly [key: string, action: string]> = [
  ['WASD', 'Move'], ['Mouse', 'Look'], ['Shift', 'Run'],
  ['Shift + Space', 'Free-run'], ['Space', 'Jump · climb · dodge'], ['E / LMB', 'Strike'],
  ['F / RMB', 'Block'], ['F + E', 'Counter'], ['G', 'Break a guard'],
  ['Q', 'Khanjar ↔ talwar'], ['T', 'Throw knife'], ['V', 'Roll from arrows'],
  ['C', 'Let go'], ['R', 'Restart'],
];

const PAD_CONTROLS: ReadonlyArray<readonly [key: string, action: string]> = [
  ['Left stick', 'Move'], ['Right stick', 'Look'], ['RT', 'Run'],
  ['RT + A', 'Free-run'], ['A', 'Jump · climb · dodge'], ['X', 'Strike'],
  ['LB', 'Block'], ['B', 'Break a guard'], ['Y', 'Khanjar ↔ talwar'],
  ['RB', 'Throw knife'], ['D-pad down', 'Roll'], ['View', 'Restart'],
];

const keyRows = (rows: typeof CONTROLS): string =>
  `<div class="kh-controls">${rows.map(([k, a]) => `<div><span class="kh-key">${k}</span>${a}</div>`).join('')}</div>`;

/** The controls are taught in play; the full list waits behind a fold for whoever wants it first. */
const TITLE_HTML = `
  <h1 class="kh-title">Khanjar</h1>
  <p class="kh-sub">Agra, 1656</p>
  ${ORNAMENT}
  <p class="kh-premise">The Emperor is old, and he has four sons. Three months ago your father, who kept this city for
  him, was killed on the walk home. The watch wrote that a Rajput did it. The couriers above the bazaar have another
  name for you.</p>
  <button class="kh-button" id="start" type="button">Begin</button>
  <details class="kh-keys"><summary>Controls</summary>${keyRows(CONTROLS)}<p class="kh-hint">With a controller</p>${keyRows(PAD_CONTROLS)}</details>`;

const ENDINGS = {
  complete: {
    title: 'The First Name',
    text: 'Rai Mukund is dead. The next name in his book is Ghazanfar, naib-kotwal of Agra: two hundred rupees, for a katar.',
  },
  failed: {
    title: 'Fallen',
    text: 'The qiladar’s men leave you in the dust of the fort. By morning someone will write that a Rajput did it.',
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

/** What the last page says about this attempt. */
export interface Ended {
  /** Optional objectives finished, as sentences. */
  readonly done: readonly string[];
  /** How it was done, line by line. */
  readonly rows: readonly { readonly label: string; readonly value: string }[];
  /** Where a fallen man can go on from ("the maidan"), or null when only the beginning is left. */
  readonly from: string | null;
}

export class EndScreen {
  private readonly root = element('div', 'kh-screen kh-hidden');
  private readonly heading = element('h1', 'kh-end-title');
  private readonly text = element('p', 'kh-end-text');
  private readonly record = element('dl', 'kh-record');
  private readonly extras = element('ul', 'kh-end-extras');
  private readonly onward = pageButton('kh-button', 'resume');
  private readonly again = pageButton('kh-button', 'restart');

  constructor(on: { again: () => void; resume: () => void }) {
    loadTheme();
    const folio = element('div', 'kh-folio');
    this.again.addEventListener('click', on.again);
    this.onward.addEventListener('click', on.resume);
    folio.append(
      this.heading, element('div', '', ORNAMENT), this.text, this.record, this.extras, this.onward, this.again,
      element('p', 'kh-hint', '<span class="kh-key">Enter</span> · A on a controller'),
    );
    this.root.append(folio);
    document.body.append(this.root);
  }

  show(ending: Ending, { done, rows, from }: Ended): void {
    this.extras.replaceChildren(...done.map((line) => element('li', '', line)));
    this.record.replaceChildren(...rows.flatMap(({ label, value }) => [element('dt', '', label), element('dd', '', value)]));
    this.record.classList.toggle('kh-hidden', rows.length === 0);
    this.heading.textContent = ENDINGS[ending].title;
    this.heading.classList.toggle('kh-failed', ending === 'failed');
    this.text.textContent = ENDINGS[ending].text;
    const onward = ending === 'failed' && from !== null;
    this.onward.classList.toggle('kh-hidden', !onward);
    this.onward.textContent = `Go on from ${from}`;
    this.again.textContent = onward ? 'Start again from the bazaar' : 'Play again';
    this.again.className = onward ? 'kh-again' : 'kh-button';
    this.root.dataset.ending = ending;
    this.root.classList.remove('kh-hidden');
  }

  hide(): void {
    this.root.classList.add('kh-hidden');
  }
}

function pageButton(className: string, id: string): HTMLElement {
  const button = element('button', className);
  button.id = id;
  button.setAttribute('type', 'button');
  return button;
}
