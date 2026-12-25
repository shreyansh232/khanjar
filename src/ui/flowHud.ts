// The level's own words on screen: what is overheard, what is being taught, and each new step of the contract as it
// begins. All of it is text the player can ignore.
import { element } from './theme';
import './flow.css';

const STEP_MS = 3600;

export class FlowHud {
  private readonly root = element('div', 'kh-layer kh-hud kh-flow');
  private readonly speaker = element('span', 'kh-overheard-who');
  private readonly words = element('span', 'kh-overheard-words');
  private readonly overheard = element('p', 'kh-overheard kh-hidden');
  private readonly keys = element('span', 'kh-lesson-keys');
  private readonly advice = element('span', '');
  private readonly lesson = element('p', 'kh-lesson kh-hidden');
  private readonly step = element('p', 'kh-step kh-hidden');
  private readonly slip = element('p', 'kh-slip kh-hidden');
  private shownLine: string | null = null;
  private shownLesson: string | null = null;
  private shownNote: string | null = null;
  private stepTimer = 0;

  constructor() {
    this.overheard.append(this.speaker, this.words);
    this.lesson.append(this.keys, this.advice);
    this.root.setAttribute('aria-live', 'polite');
    this.root.append(this.step, this.slip, this.lesson, this.overheard);
    document.body.append(this.root);
  }

  hear(line: { who: string; text: string } | null): void {
    const text = line?.text ?? null;
    if (text === this.shownLine) return;
    this.shownLine = text;
    this.overheard.classList.toggle('kh-hidden', !line);
    if (!line) return;
    this.speaker.textContent = line.who;
    this.words.textContent = line.text;
  }

  teach(lesson: { id: string; keys: readonly string[]; text: string } | null): void {
    const id = lesson?.id ?? null;
    if (id === this.shownLesson) return;
    this.shownLesson = id;
    this.lesson.classList.toggle('kh-hidden', !lesson);
    if (!lesson) return;
    this.lesson.dataset.lesson = lesson.id;
    this.keys.replaceChildren(...lesson.keys.map((k) => element('span', 'kh-key', k)));
    this.advice.textContent = lesson.text;
  }

  /** A slip of paper in Arman's hand, or none. */
  note(text: string | null): void {
    if (text === this.shownNote) return;
    this.shownNote = text;
    this.slip.classList.toggle('kh-hidden', !text);
    if (text) this.slip.textContent = text;
  }

  /** Names a new step of the contract, then leaves it to the card in the corner. */
  announce(title: string): void {
    this.step.textContent = title;
    this.step.classList.remove('kh-hidden');
    window.clearTimeout(this.stepTimer);
    this.stepTimer = window.setTimeout(() => this.step.classList.add('kh-hidden'), STEP_MS);
  }

  clear(): void {
    this.hear(null);
    this.teach(null);
    this.note(null);
    window.clearTimeout(this.stepTimer);
    this.step.classList.add('kh-hidden');
  }
}
