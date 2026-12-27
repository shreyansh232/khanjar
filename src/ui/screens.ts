// Full-screen folios: the two endings, and what they share with the title page (titlePage.ts).
import { element } from './theme';
import './screens.css';

export const ORNAMENT = '<div class="kh-rule"><span>&#10022;</span></div>';

export const CONTROLS: ReadonlyArray<readonly [key: string, action: string]> = [
  ['WASD', 'Move'], ['Mouse', 'Look'], ['Shift', 'Run'],
  ['Shift + Space', 'Free-run'], ['Space', 'Jump · climb · dodge'], ['E / LMB', 'Strike'],
  ['F / RMB', 'Block'], ['F + E', 'Counter'], ['G', 'Break a guard'],
  ['Q', 'Khanjar ↔ talwar'], ['T', 'Throw knife'], ['V', 'Roll from arrows'],
  ['C', 'Creep · let go'], ['X', 'Whistle'], ['Hold R', 'Restart'], ['P', 'Pause'],
];

const TITLES = { complete: 'The First Name', failed: 'Fallen' } as const;

export type Ending = keyof typeof TITLES;

/** What the last page says about this attempt. */
export interface Ended {
  /** How things stand now, in a sentence or two. */
  readonly text: string;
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

  show(ending: Ending, { text, done, rows, from }: Ended): void {
    this.extras.replaceChildren(...done.map((line) => element('li', '', line)));
    this.record.replaceChildren(...rows.flatMap(({ label, value }) => [element('dt', '', label), element('dd', '', value)]));
    this.record.classList.toggle('kh-hidden', rows.length === 0);
    this.heading.textContent = TITLES[ending];
    this.heading.classList.toggle('kh-failed', ending === 'failed');
    this.text.textContent = text;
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
