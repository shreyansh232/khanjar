// The pause folio: opens when play loses the player (pointer lock, window focus, a hidden tab) or on P /
// pad Menu. While it is up the world is frozen and no key reaches the game.
import { events } from '../core/events';
import type { Input } from '../core/input';
import { type Quality, settings } from '../core/settings';
import { CONTROLS } from './screens';
import { element } from './theme';
import './pause.css';

export interface PauseDeps {
  input: Input;
  /** The element that holds the pointer lock. */
  canvas: HTMLElement;
  /** A contract under way: not the title or an end page. */
  playing(): boolean;
  cutscene(): boolean;
  /** Another picture quality is being made ready: play cannot go on until it is. */
  changingPicture(): boolean;
  restart(): void;
}

export interface Pause {
  /** Call once a frame before stepping the game; true when this frame must not step it. */
  update(): boolean;
}

/** An Esc this soon after opening is the one that opened it (ms); as is a lock lost this soon after a cutscene. */
const SAME_PRESS = 500;
const QUALITIES: readonly Quality[] = ['high', 'medium', 'low'];
const UP = ['ArrowUp', 'KeyW'];
const DOWN = ['ArrowDown', 'KeyS'];
/** Stick travel that counts as a step through the menu. */
const STICK_STEP = 0.6;

const HTML = `
  <div class="kh-folio kh-pause-folio" role="dialog" aria-modal="true" aria-label="Paused">
    <h2 class="kh-end-title">Paused</h2>
    <button class="kh-button" data-act="resume" type="button">Resume</button>
    <button class="kh-button" data-act="restart" type="button">Restart contract</button>
    <label class="kh-setting">Volume<input data-set="volume" type="range" min="0" max="1" step="0.05"></label>
    <label class="kh-setting">Look speed<input data-set="sensitivity" type="range" min="0.2" max="3" step="0.1"></label>
    <button class="kh-setting kh-choice" data-act="quality" type="button">Picture<span></span></button>
    <div class="kh-controls">${CONTROLS.map(([k, a]) => `<div><span class="kh-key">${k}</span>${a}</div>`).join('')}</div>
  </div>`;

export function createPause(deps: PauseDeps): Pause {
  const root = element('div', 'kh-screen kh-pause kh-hidden', HTML);
  const chip = element('div', 'kh-relock kh-hidden', 'Click to continue');
  document.body.append(root, chip);
  const part = <T extends HTMLElement>(selector: string): T => root.querySelector(selector) as T;
  const resumeButton = part<HTMLButtonElement>('[data-act="resume"]');
  const restartButton = part('[data-act="restart"]');
  const volume = part<HTMLInputElement>('[data-set="volume"]');
  const sensitivity = part<HTMLInputElement>('[data-set="sensitivity"]');
  const quality = part('[data-act="quality"] span');
  const stops = [...root.querySelectorAll<HTMLElement>('button, input')];
  let paused = false;
  /** What to do as soon as the new picture is ready: he has asked to go on. */
  let asked: (() => void) | null = null;
  let openedAt = 0;
  let cutsceneAt = -Infinity;
  /** The pointer has been captured at some time, so its absence now is worth a prompt. */
  let locked = false;
  /** It is captured now: only losing it pauses, not a second word that it is free (browsers send those). */
  let held = false;
  let stickHeld = false;

  function show(): void {
    volume.value = String(settings.values.volume);
    sensitivity.value = String(settings.values.sensitivity);
    quality.textContent = settings.values.quality;
    // A scene would play on over the fresh start, so it cannot be restarted from under one.
    restartButton.classList.toggle('kh-hidden', deps.cutscene());
  }

  function open(): void {
    if (paused || !deps.playing()) return;
    paused = true;
    openedAt = performance.now();
    show();
    root.classList.remove('kh-hidden');
    resumeButton.focus();
    events.emit('pause', { paused: true });
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /** Closes the page, or remembers to do so when the new picture is ready. */
  function close(then: () => void = () => undefined): void {
    if (!paused) return;
    if (deps.changingPicture()) {
      asked = () => close(then);
      return;
    }
    paused = false;
    root.classList.add('kh-hidden');
    (document.activeElement as HTMLElement | null)?.blur();
    events.emit('pause', { paused: false });
    // Refused for a second or so after Esc (and always from the pad): the prompt then asks for a click.
    deps.input.lockPointer();
    then();
  }

  function move(step: number): void {
    const shown = stops.filter((el) => !el.classList.contains('kh-hidden'));
    const at = shown.indexOf(document.activeElement as HTMLElement);
    shown[(Math.max(0, at) + step + shown.length) % shown.length].focus();
  }

  /** The focused slider moves by `steps`; anything else ignores it. */
  function slide(steps: number): void {
    const slider = document.activeElement;
    if (!(slider instanceof HTMLInputElement)) return;
    if (steps > 0) slider.stepUp();
    else slider.stepDown();
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /** Controller: D-pad or left stick to choose and adjust, A to press, B or Menu to go back. */
  function drive(): void {
    const { input } = deps;
    const { forward, strafe } = input.moveAxes();
    const stick = Math.abs(forward) > STICK_STEP || Math.abs(strafe) > STICK_STEP;
    const flick = stick && !stickHeld;
    stickHeld = stick;
    if (input.wasPressed('KeyP') || input.wasPressed('KeyC')) return close();
    if (input.wasPressed('PadUp') || (flick && forward > STICK_STEP)) move(-1);
    if (input.wasPressed('PadDown') || (flick && forward < -STICK_STEP)) move(1);
    if (input.wasPressed('PadLeft') || (flick && strafe < -STICK_STEP)) slide(-1);
    if (input.wasPressed('PadRight') || (flick && strafe > STICK_STEP)) slide(1);
    if (input.wasPressed('Space')) (document.activeElement as HTMLElement | null)?.click();
  }

  root.addEventListener('input', (e) => {
    const slider = e.target as HTMLInputElement;
    settings.set({ [slider.dataset.set as 'volume' | 'sensitivity']: Number(slider.value) });
  });
  root.addEventListener('click', (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'resume') close();
    if (act === 'restart') close(() => deps.restart());
    if (act === 'quality') {
      settings.set({ quality: QUALITIES[(QUALITIES.indexOf(settings.values.quality) + 1) % QUALITIES.length] });
      show();
    }
  });
  // Capture: keys typed at the menu stop here, before the game's own listener.
  window.addEventListener('keydown', (e) => {
    if (!paused) return;
    e.stopPropagation();
    if (e.code === 'KeyP' || (e.code === 'Escape' && performance.now() - openedAt > SAME_PRESS)) return close();
    const step = UP.includes(e.code) ? -1 : DOWN.includes(e.code) ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    move(step);
  }, true);
  document.addEventListener('pointerlockchange', () => {
    const has = document.pointerLockElement === deps.canvas;
    // Only the loss of a lock pauses; Esc that skips a cutscene loses it too, and must not.
    if (!has && held && !deps.cutscene() && performance.now() - cutsceneAt > SAME_PRESS) open();
    held = has;
    locked ||= has;
  });
  window.addEventListener('blur', open);
  document.addEventListener('visibilitychange', () => { if (document.hidden) open(); });

  return {
    update(): boolean {
      if (deps.cutscene()) cutsceneAt = performance.now();
      // A controller needs no pointer, so it is never asked for a click.
      const wanted = !paused && locked && !deps.input.usingPad && deps.playing() && document.pointerLockElement === null;
      chip.classList.toggle('kh-hidden', !wanted);
      if (!paused) {
        if (!deps.input.wasPressed('KeyP') || !deps.playing()) return false;
        open();
        return true;
      }
      const waiting = deps.changingPicture();
      resumeButton.textContent = waiting ? 'Preparing the picture' : 'Resume';
      resumeButton.ariaBusy = String(waiting);
      if (!waiting && asked) {
        const go = asked;
        asked = null;
        go();
        return true;
      }
      // The frame that closes it stays frozen too, so the press that chose "Resume" does nothing in the world.
      drive();
      return true;
    },
  };
}
