// The title page. It goes up before the game has been fetched and stays while the city is made ready behind it. Begin
// can be pressed at any time: early, the page says it is preparing and opens by itself as soon as all is there.
import { CONTROLS, ORNAMENT } from './screens';
import { element } from './theme';

const PAD_CONTROLS: ReadonlyArray<readonly [key: string, action: string]> = [
  ['Left stick', 'Move'], ['Right stick', 'Look'], ['RT', 'Run'],
  ['RT + A', 'Free-run'], ['A', 'Jump · climb · dodge'], ['X', 'Strike'],
  ['LB', 'Block'], ['B', 'Break a guard'], ['Y', 'Khanjar ↔ talwar'],
  ['RB', 'Throw knife'], ['D-pad down', 'Roll'], ['Menu', 'Pause'], ['Hold View', 'Restart'],
];

const keyRows = (rows: typeof CONTROLS): string =>
  `<div class="kh-controls">${rows.map(([k, a]) => `<div><span class="kh-key">${k}</span>${a}</div>`).join('')}</div>`;

/** The controls are taught in play; the full list waits behind a fold for whoever wants it first. */
const HTML = `
  <h1 class="kh-title">Khanjar</h1>
  <p class="kh-sub">Agra, 1656</p>
  ${ORNAMENT}
  <p class="kh-premise">The Emperor is old, and he has four sons. Three months ago your father, who kept this city for
  him, was killed on the walk home. The watch wrote that a Rajput did it. The couriers above the bazaar have another
  name for you.</p>
  <button class="kh-button" id="start" type="button">Begin</button>
  <div class="kh-readying" role="progressbar" aria-label="Making the city ready" aria-valuemin="0" aria-valuemax="100"><i></i></div>
  <p class="kh-status" role="status"></p>
  <details class="kh-keys"><summary>Controls</summary>${keyRows(CONTROLS)}<p class="kh-hint">With a controller</p>${keyRows(PAD_CONTROLS)}</details>`;

/** `asked`: Begin was pressed before the game was ready. */
type State = 'preparing' | 'asked' | 'ready' | 'closed' | 'failed';

export class TitlePage {
  private readonly root = element('div', 'kh-screen');
  private readonly button: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly status: HTMLElement;
  private state: State = 'preparing';
  /** What the page is busy with. */
  private doing = 'Fetching the city. It opens as soon as it is ready.';
  private opened: () => void = () => undefined;

  /** `onEarly` runs inside an early press, for what a browser only allows there (sound, holding the pointer). */
  constructor(private readonly onEarly: () => void = () => undefined) {
    const folio = element('div', 'kh-folio', HTML);
    const part = (selector: string): HTMLElement => folio.querySelector<HTMLElement>(selector)!;
    this.button = part('#start');
    this.bar = part('.kh-readying');
    this.status = part('.kh-status');
    this.button.addEventListener('click', () => this.begin());
    window.addEventListener('keydown', this.earlyKey);
    this.root.append(folio);
    document.body.append(this.root);
  }

  /** The last page broke off: says so, and that Begin goes on from `place`, if he had got that far. */
  goingOn(place: string | null): void {
    this.button.textContent = place ? 'Go on' : 'Begin again';
    this.status.textContent = `The graphics card dropped the picture.${place ? ` You go on from ${place}.` : ''}`;
    this.root.classList.add('kh-goes-on');
  }

  /** What Begin starts. */
  whenBegun(opened: () => void): void {
    this.opened = opened;
  }

  /** How much of the game is there, 0..1. It never runs backwards, whatever turns up late. */
  progress(share: number): void {
    const percent = Math.max(Number(this.bar.ariaValueNow ?? 0), Math.round(Math.min(1, share) * 100));
    this.bar.ariaValueNow = String(percent);
    this.bar.style.setProperty('--ready', String(percent / 100));
  }

  /** Says from now on that it is `doing` this. */
  tell(doing: string): void {
    this.doing = doing;
    if (this.state === 'asked') this.status.textContent = doing;
  }

  /** The game can start: opens it at once if that was already asked for. */
  ready(): void {
    const asked = this.state === 'asked';
    this.state = 'ready';
    window.removeEventListener('keydown', this.earlyKey);
    this.progress(1);
    this.root.classList.add('kh-is-ready');
    if (asked) this.begin();
  }

  /** Closes the page and starts the contract (Begin, Enter, or the pad's A / Menu), or remembers to do so when ready. */
  begin(): void {
    if (this.state === 'failed') window.location.reload();
    if (this.state === 'preparing') {
      this.state = 'asked';
      this.root.classList.add('kh-is-asked');
      this.status.textContent = this.doing;
      this.onEarly();
    }
    if (this.state !== 'ready') return;
    this.state = 'closed';
    this.root.remove();
    this.opened();
  }

  /** The game cannot start: says why, and offers to try again. */
  fail(reason: string): void {
    this.state = 'failed';
    document.exitPointerLock(); // an early Begin has taken the pointer, and now it is needed here
    this.root.classList.remove('kh-is-asked');
    this.root.classList.add('kh-has-failed');
    this.status.textContent = reason;
    this.button.textContent = 'Try again';
  }

  /** Until the game reads the keys itself. The button and the fold answer to these keys on their own. */
  private readonly earlyKey = (e: KeyboardEvent): void => {
    if (e.repeat || (e.target as Element).closest?.('button, summary')) return;
    if (e.code === 'Enter' || e.code === 'Space') this.begin();
  };
}
