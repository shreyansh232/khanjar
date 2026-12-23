// The cutscene overlay: letterbox bars, subtitles, name cards, sheets of paper, fades to black,
// the night grade and the hold-to-skip ring. While it is up the HUD and markers are hidden.
import { element, loadTheme } from '../ui/theme';
import { PinView } from './pins';
import { SheetView, type Sheet } from './sheets';
import type { Line } from './timeline';
import type { Card, Grade } from './types';
import './story.css';

export class CutsceneOverlay {
  private readonly root = element('div', 'kh-cine');
  private readonly black = element('div', 'kh-cine-black');
  private readonly focus = element('div', 'kh-focus kh-hidden');
  private readonly sheets = new SheetView();
  readonly pins = new PinView();
  private readonly card = element('div', 'kh-card kh-hidden');
  private readonly cardTitle = element('div', 'kh-card-title');
  private readonly cardSub = element('div', 'kh-card-sub');
  private readonly subtitle = element('div', 'kh-subtitle kh-hidden');
  private readonly speaker = element('span', 'kh-speaker');
  private readonly text = element('p', 'kh-line');
  private readonly skip = element('div', 'kh-skip kh-hidden');
  private shownLine: Line | null = null;
  private shownCard: Card | null = null;

  constructor() {
    loadTheme();
    this.card.append(this.cardTitle, element('div', 'kh-rule', '<span>&#10022;</span>'), this.cardSub);
    this.subtitle.append(this.speaker, this.text);
    this.skip.innerHTML = '<span class="kh-skip-ring"></span>Hold <span class="kh-key">Enter</span> or <span class="kh-key">A</span> to skip';
    this.root.append(
      element('div', 'kh-bar kh-bar-top'), element('div', 'kh-bar kh-bar-bottom'),
      this.focus, this.pins.root, this.sheets.root, this.black, this.card, this.subtitle, this.skip,
    );
    document.body.append(this.root);
  }

  open(): void {
    document.body.dataset.cutscene = 'true';
    this.root.dataset.active = 'true';
  }

  close(): void {
    delete document.body.dataset.cutscene;
    delete document.body.dataset.grade;
    this.root.dataset.active = 'false';
    this.setBlack(0);
    this.setFocus(null);
    this.showSheets([], 0);
    this.pins.clear();
    this.showLine(null);
    this.showCard(null);
    this.showSkip(false, 0);
  }

  /** Retracts the letterbox bars early (the hand-over to play at the end of the prologue). */
  releaseBars(): void {
    this.root.dataset.active = 'false';
  }

  /** `alone`: only the card shows on the black. */
  setBlack(amount: number, alone = false): void {
    this.black.style.opacity = amount.toFixed(3);
    this.root.dataset.black = String(alone);
  }

  /** Softens the picture away from a face at `x`, `y` (0..1 of the screen) filling `size` of its height; null sharpens it all. */
  setFocus(face: { x: number; y: number; size: number } | null): void {
    this.focus.classList.toggle('kh-hidden', !face);
    if (!face) return;
    this.focus.style.setProperty('--x', `${(face.x * 100).toFixed(1)}%`);
    this.focus.style.setProperty('--y', `${(face.y * 100).toFixed(1)}%`);
    this.focus.style.setProperty('--r', `${(face.size * 100).toFixed(1)}vh`);
  }

  showSheets(sheets: readonly Sheet[], local: number): void {
    this.sheets.show(sheets, local);
  }

  setGrade(grade: Grade | undefined): void {
    if (grade) document.body.dataset.grade = grade;
    else delete document.body.dataset.grade;
  }

  showLine(line: Line | null): void {
    if (line === this.shownLine) return;
    this.shownLine = line;
    this.subtitle.classList.toggle('kh-hidden', !line);
    if (!line) return;
    this.speaker.textContent = line.speaker;
    this.text.textContent = line.text;
    this.subtitle.classList.remove('kh-enter');
    void this.subtitle.offsetWidth; // restart the entry animation for each new line
    this.subtitle.classList.add('kh-enter');
  }

  showCard(card: Card | null): void {
    if (card === this.shownCard) return;
    this.shownCard = card;
    this.card.classList.toggle('kh-hidden', !card);
    this.cardTitle.textContent = card?.title ?? '';
    this.cardSub.textContent = card?.subtitle ?? '';
  }

  showSkip(visible: boolean, progress: number): void {
    this.skip.classList.toggle('kh-hidden', !visible);
    this.skip.style.setProperty('--skip', progress.toFixed(3));
  }
}
