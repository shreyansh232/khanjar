// R sits among the combat keys, so in play a restart takes a deliberate hold; a bar shows it filling.
import { element, loadTheme } from './theme';
import './pause.css';

export const HOLD_SECONDS = 0.8;

export class HoldToRestart {
  private readonly root: HTMLElement | null = null;
  private held = 0;
  /** The key must come up before it can restart (again). */
  private armed = true;

  /** `show` draws the bar; tests run without a page. */
  constructor(show = typeof document !== 'undefined') {
    if (!show) return;
    loadTheme();
    this.root = element('div', 'kh-hold kh-hidden', 'Hold to restart<i></i>');
    document.body.append(this.root);
  }

  /** `down` is the key, `live` whether a hold counts now. True on the frame the hold completes. */
  update(dt: number, down: boolean, live: boolean): boolean {
    this.armed ||= !down;
    if (!down || !live) {
      // A key already down when play begins (the press that restarted an end page) does not count.
      this.armed &&= !down;
      this.held = 0;
    } else if (this.armed) {
      this.held += dt;
    }
    const done = this.held >= HOLD_SECONDS;
    if (done) {
      this.armed = false;
      this.held = 0;
    }
    this.draw();
    return done;
  }

  private draw(): void {
    this.root?.classList.toggle('kh-hidden', this.held === 0);
    this.root?.style.setProperty('--fill', String(this.held / HOLD_SECONDS));
  }
}
