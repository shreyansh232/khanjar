// The mixing desk: a fader per kind of sound, each with its own duck, into a limiter and the player's volume.
import { events } from '../core/events';
import { settings } from '../core/settings';
import { Reverb } from './reverb';

/** Blows and steps, voices, the world's beds, the score, and what belongs to a scene. */
export type Bus = 'sfx' | 'voice' | 'ambience' | 'music' | 'story';

const FADERS: Record<Bus, number> = { sfx: 1, voice: 0.95, ambience: 1, music: 0.75, story: 1 };
/** What stays audible under a scene: the world drops back so the words and the foley carry. */
const UNDER_SCENE: Partial<Record<Bus, number>> = { ambience: 0.5, sfx: 0.7, voice: 0.35 };
/** What stays audible while the game is paused. */
const PAUSED: Record<Bus, number> = { sfx: 0, voice: 0, ambience: 0.12, music: 0.3, story: 0 };
const DUCK_SECONDS = 0.35;
const PAUSE_SECONDS = 0.08;
const BUSES = Object.keys(FADERS) as Bus[];

/** Loudness follows the ear, not the slider: half way along sounds about half as loud. */
export const volumeGain = (volume: number): number => volume ** 1.7;

export class Mixer {
  readonly reverb: Reverb;
  private readonly inputs = {} as Record<Bus, GainNode>;
  private readonly ducks = {} as Record<Bus, GainNode>;
  private readonly output: GainNode;
  private paused = false;
  private scene = false;

  constructor(private readonly ctx: AudioContext) {
    const master = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 6;
    limiter.ratio.value = 14;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.14;
    // The compressor makes up the gain it takes; this keeps the peaks of a fight 3 dB under full scale at full volume.
    const ceiling = ctx.createGain();
    ceiling.gain.value = 0.9;
    this.output = ctx.createGain();
    this.output.gain.value = volumeGain(settings.values.volume);
    master.connect(limiter).connect(ceiling).connect(this.output).connect(ctx.destination);
    this.reverb = new Reverb(ctx, master);
    for (const bus of BUSES) {
      const fader = ctx.createGain();
      const duck = ctx.createGain();
      fader.gain.value = FADERS[bus];
      fader.connect(duck).connect(master);
      this.inputs[bus] = fader;
      this.ducks[bus] = duck;
    }
    settings.onChange(({ volume }) => this.output.gain.setTargetAtTime(volumeGain(volume), ctx.currentTime, 0.03));
    events.on('pause', ({ paused }) => { this.paused = paused; this.balance(PAUSE_SECONDS); });
    events.on('cutsceneStart', () => { this.scene = true; this.balance(DUCK_SECONDS); });
    events.on('cutsceneEnd', () => { this.scene = false; this.balance(DUCK_SECONDS); });
  }

  input(bus: Bus): AudioNode { return this.inputs[bus]; }

  /** Where to listen in: the whole mix, and each bus after its duck. */
  get taps(): Readonly<Record<'mix' | Bus, AudioNode>> { return { mix: this.output, ...this.ducks }; }

  private balance(seconds: number): void {
    for (const bus of BUSES) {
      const level = this.paused ? PAUSED[bus] : this.scene ? UNDER_SCENE[bus] ?? 1 : 1;
      this.ducks[bus].gain.setTargetAtTime(level, this.ctx.currentTime, seconds);
    }
  }
}
