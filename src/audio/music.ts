// The score. Mostly it is silent: a phrase of flute or sarangi now and then while nothing is wrong. Being hunted and
// fighting are two loops on one beat, always running, so one gives way to the other on the bar line. Everything else is
// a single phrase played at its moment.
import { events } from '../core/events';
import type { AudioEngine, Loop } from './engine';

export type Mood = 'silence' | 'calm' | 'hunt' | 'combat';
export type Phrase = 'calm_1' | 'calm_2' | 'after' | 'grief' | 'struck' | 'seal' | 'done' | 'fallen';

/** 100 beats a minute, four to a bar, eight bars to a loop: both loops are cut to exactly this. */
const BEAT = 0.6;
export const BAR = BEAT * 4;
export const LOOP_SECONDS = BAR * 8;
/** Measured to sit about 4 LU under the blows. */
const LEVELS = { hunt: 0.42, combat: 0.46 };
const FADE = { in: 0.25, out: 0.9 };
/** Seconds of quiet between two calm phrases, from and to. */
const CALM_GAP = [45, 100] as const;
const FIRST_CALM = 6;
const PHRASE_LEVEL: Partial<Record<Phrase, number>> = { calm_1: 0.55, calm_2: 0.55 };

/** The next bar line of a grid that began at `start`, never less than a moment away. */
export function nextBar(now: number, start: number): number {
  return start + Math.ceil((now + 0.05 - start) / BAR) * BAR;
}

export class Score {
  private loops: Partial<Record<'hunt' | 'combat', Loop>> = {};
  private start = 0;
  private mood: Mood = 'silence';
  private calmAt = FIRST_CALM;
  private playing: { element: HTMLAudioElement; fader: GainNode; name: Phrase } | null = null;
  private lastCalm: Phrase = 'calm_2';

  constructor(private readonly engine: AudioEngine) {
    events.on('pause', ({ paused }) => {
      if (paused) this.playing?.element.pause();
      else void this.playing?.element.play().catch(() => undefined);
    });
  }

  async load(): Promise<void> {
    await Promise.all((['hunt', 'combat'] as const).map((name) => this.engine.decode(name, `music/${name}`)));
    this.start = this.engine.context.currentTime + 0.1;
    for (const name of ['hunt', 'combat'] as const) this.loops[name] = this.engine.loop(name, 'music', { at: this.start, seconds: LOOP_SECONDS }) ?? undefined;
    this.calmAt = this.start + FIRST_CALM;
  }

  /** Call every frame with what the world is like now. */
  update(mood: Mood): void {
    const now = this.engine.context.currentTime;
    if (mood !== this.mood) this.change(mood, now);
    if (mood === 'calm' && !this.playing && now >= this.calmAt) {
      this.lastCalm = this.lastCalm === 'calm_1' ? 'calm_2' : 'calm_1';
      this.phrase(this.lastCalm);
    }
  }

  /** Plays one phrase now; the one before it gives way. */
  phrase(name: Phrase): void {
    this.hush(0.6);
    const { context: ctx, mixer, debug } = this.engine;
    const element = new Audio(this.engine.url(`music/${name}`));
    const fader = new GainNode(ctx, { gain: PHRASE_LEVEL[name] ?? 0.95 });
    ctx.createMediaElementSource(element).connect(fader).connect(mixer.input('music'));
    const mine = { element, fader, name };
    this.playing = mine;
    element.onended = () => {
      fader.disconnect();
      if (this.playing === mine) this.playing = null;
      this.calmAt = ctx.currentTime + CALM_GAP[0] + Math.random() * (CALM_GAP[1] - CALM_GAP[0]);
    };
    debug.phrase = name;
    void element.play().catch(() => debug.failed.push(name));
  }

  /** Lets go of the phrase that is playing. */
  hush(seconds: number): void {
    const old = this.playing;
    if (!old) return;
    this.playing = null;
    old.element.onended = null;
    old.fader.gain.setTargetAtTime(0, this.engine.context.currentTime, seconds / 3);
    window.setTimeout(() => { old.element.pause(); old.fader.disconnect(); }, seconds * 1000 + 100);
  }

  private change(mood: Mood, now: number): void {
    const wasCalm = this.playing?.name.startsWith('calm');
    if (wasCalm && mood !== 'calm') this.hush(1.2);
    // A fight comes in at once; everything else waits for the bar.
    const at = mood === 'combat' ? now : nextBar(now, this.start);
    for (const name of ['hunt', 'combat'] as const) {
      const level = mood === name ? LEVELS[name] : 0;
      this.engine.debug.levels[name] = level;
      this.loops[name]?.fader.gain.cancelScheduledValues(now);
      this.loops[name]?.fader.gain.setTargetAtTime(level, at, level > 0 ? FADE.in : FADE.out);
    }
    this.engine.debug.mood = mood;
    this.mood = mood;
  }
}
