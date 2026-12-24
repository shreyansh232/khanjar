// Web Audio engine: loads and decodes the sound banks, and plays one-shots placed in the world with random variation,
// a voice limit per bank, and what distance, walls and the room do to them. Silent until `unlock`.
import type { Point } from '../core/events';
import { assetUrl } from '../loading/files';
import { fetchFile, NEED } from '../loading/line';
import { airCutoff, OPEN_AIR, throughWall, wetness, type Space } from './acoustics';
import { onNextGesture, soundContext } from './context';
import { type Bank, BANKS, type BankName } from './banks';
import { type Bus, Mixer } from './mixer';
import { spatialize, vary, type Listener } from './mix';
import { renderSynth } from './synth';

export interface PlayOpts {
  gain?: number;
  rate?: number;
  /** World position; omitted for sounds made by the player or by the interface. */
  at?: Point;
  /** Heard from at least this far away, m (an outcry in the crowd never lands in the player's ear). */
  minDistance?: number;
  /** Seconds from now. */
  delay?: number;
}

/** A sound that is playing and can be let go of early. */
export interface Playing { stop(fadeSeconds: number): void }

/** What the engine asks of the world for each placed sound. */
export interface Ear {
  listener(): Listener;
  openTo(at: Point): number;
  spaceNow(seconds: number): Space;
}

/** What tests read from `window.__khanjar.audio`. */
export interface AudioDebug {
  playedCount: Record<string, number>;
  contextState: string;
  /** Decoded length in seconds of every loaded file. */
  durations: Record<string, number>;
  failed: string[];
  /** Target level of each ambience and music layer. */
  levels: Record<string, number>;
  /** The last few file stems played, newest last. */
  recent: string[];
  /** One-shot sounds playing right now (leak probe: must fall back to zero). */
  readonly voices: number;
  /** The kind of space the listener is in (its echo is playing). */
  readonly space: Space | null;
  /** What the score is doing: silence, calm, hunt or combat. */
  mood: string;
  /** The last single phrase the score played. */
  phrase: string | null;
  /** The whole mix just before the speakers, and each bus as it leaves the desk: for tests that record them. */
  readonly taps: Readonly<Record<'mix' | Bus, AudioNode>>;
}

/** Heard in the first seconds of the first scene. */
const AT_CURTAIN: readonly BankName[] = ['quill', 'stamp'];
const RECENT_LIMIT = 24;
/** Silence an MP3 encoder puts before the first sample, s; present only where the browser has not already cut it. */
const ENCODER_DELAY = 1105 / 44_100;
/** Sounds quieter than this are not worth a voice. */
const INAUDIBLE = 0.008;

export class AudioEngine {
  readonly debug: AudioDebug;
  readonly context = soundContext();
  readonly mixer = new Mixer(this.context);
  private loading: Promise<void> | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly voices = new Map<BankName, number>();
  private readonly lastFile = new Map<BankName, string>();

  constructor(private readonly ear: Ear) {
    const { context, mixer, voices } = this;
    this.debug = {
      playedCount: {},
      get contextState() { return context.state; },
      durations: {},
      failed: [],
      levels: {},
      recent: [],
      get voices() { return [...voices.values()].reduce((n, v) => n + v, 0); },
      get space() { return mixer.reverb.space; },
      mood: 'silence',
      phrase: null,
      taps: mixer.taps,
    };
  }

  /** Resumes the context (call from a user gesture); true once sound can be heard. Safe to repeat. */
  async unlock(): Promise<boolean> {
    await this.context.resume(); // an earlier gesture (e.g. a bare Shift) may not have counted
    return this.context.state === 'running';
  }

  /** Fetches and decodes every bank. Works before any gesture, so the first scene already has its sounds. */
  load(): Promise<void> {
    this.loading ??= this.loadBanks();
    return this.loading;
  }

  /** Decodes `path` (under assets/audio, without its extension) under `name`; `need` says how soon it is wanted (loading/line.ts). */
  async decode(name: string, path: string, need: number = NEED.sounds): Promise<AudioBuffer | null> {
    try {
      const buffer = await this.context.decodeAudioData(await fetchFile(soundFile(path), need));
      this.buffers.set(name, buffer);
      this.debug.durations[name] = buffer.duration;
      return buffer;
    } catch {
      this.debug.failed.push(name);
      return null;
    }
  }

  /** Where the sound file `path` (under assets/audio, without its extension) is served. */
  url(path: string): string {
    return assetUrl(soundFile(path));
  }

  /** Follows the listener into another room. Call every frame. */
  update(): void {
    this.mixer.reverb.enter(this.ear.spaceNow(this.context.currentTime));
  }

  /** Plays one random variant from a bank (never the same file twice running). Null when it would not be heard. */
  play(name: BankName, opts: PlayOpts = {}): Playing | null {
    const ctx = this.context;
    const bank: Bank = BANKS[name];
    if (ctx.state !== 'running' || (this.voices.get(name) ?? 0) >= bank.cap) return null;
    const { gain, pan, distance } = opts.at
      ? spatialize(this.ear.listener(), opts.at, opts.minDistance, bank.carries)
      : { gain: 1, pan: 0, distance: 0 };
    const file = this.pick(name);
    const buffer = this.buffers.get(file);
    if (gain <= INAUDIBLE || !buffer) return null;

    const variation = vary(Math.random);
    const wall = opts.at && distance > 2 ? throughWall(this.ear.openTo(opts.at)) : { gain: 1, cutoff: OPEN_AIR };
    const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: (opts.rate ?? 1) * variation.rate });
    const level = new GainNode(ctx, { gain: (opts.gain ?? 1) * bank.gain * variation.gain * gain * wall.gain });
    const nodes: AudioNode[] = [source, level];
    let tail: AudioNode = source;
    const cutoff = Math.min(wall.cutoff, airCutoff(distance));
    if (cutoff < OPEN_AIR) {
      const air = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: cutoff, Q: 0.4 });
      nodes.push(air);
      tail = tail.connect(air);
    }
    tail.connect(level);
    const panner = new StereoPannerNode(ctx, { pan });
    const send = new GainNode(ctx, { gain: this.echo(bank.bus, distance) });
    nodes.push(panner, send);
    level.connect(panner).connect(this.mixer.input(bank.bus));
    level.connect(send).connect(this.mixer.reverb.input);

    this.voices.set(name, (this.voices.get(name) ?? 0) + 1);
    source.onended = () => {
      this.voices.set(name, (this.voices.get(name) ?? 1) - 1);
      for (const node of nodes) node.disconnect();
    };
    source.start(ctx.currentTime + (opts.delay ?? 0));
    this.record(name, file);
    return {
      stop: (fade) => {
        level.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
        source.stop(ctx.currentTime + fade);
      },
    };
  }

  /**
   * A looping decoded buffer with a fader of its own, silent until it is raised; null when the file is missing. With
   * `grid` it starts at that moment and is exactly that long, whatever padding the encoder left at its ends.
   */
  loop(name: string, bus: Bus, grid?: { at: number; seconds: number }): Loop | null {
    const buffer = this.buffers.get(name);
    if (!buffer) return null;
    const ctx = this.context;
    const loopStart = grid ? Math.min(ENCODER_DELAY, Math.max(0, buffer.duration - grid.seconds)) : 0;
    const source = new AudioBufferSourceNode(ctx, { buffer, loop: true, loopStart, loopEnd: grid ? loopStart + grid.seconds : 0 });
    const air = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: OPEN_AIR, Q: 0.4 });
    const fader = new GainNode(ctx, { gain: 0 });
    const panner = new StereoPannerNode(ctx);
    source.connect(air).connect(fader).connect(panner).connect(this.mixer.input(bus));
    source.start(grid?.at ?? 0, loopStart);
    return { fader, air, panner };
  }

  /** A long looping file streamed through an <audio> element, so it isn't decoded into memory. */
  stream(path: string, bus: Bus): Loop {
    const ctx = this.context;
    const element = new Audio(this.url(path));
    element.loop = true;
    const air = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: OPEN_AIR, Q: 0.4 });
    const fader = new GainNode(ctx, { gain: 0 });
    const panner = new StereoPannerNode(ctx);
    ctx.createMediaElementSource(element).connect(air).connect(fader).connect(panner).connect(this.mixer.input(bus));
    const start = (): void => {
      element.play().catch((err: unknown) => {
        // Safari wants a press of its own for this, and Begin may have been pressed long before the sound was there.
        if (err instanceof DOMException && err.name === 'NotAllowedError') onNextGesture(start);
        else this.debug.failed.push(path);
      });
    };
    start();
    return { fader, air, panner };
  }

  /** The score and a scene's own foley are not in the room. */
  private echo(bus: Bus, distance: number): number {
    if (bus === 'music' || bus === 'story') return 0;
    return wetness(this.mixer.reverb.space ?? 'open', distance);
  }

  private pick(bank: BankName): string {
    const { files } = BANKS[bank];
    const last = this.lastFile.get(bank);
    const choices = files.length > 1 ? files.filter((f) => f !== last) : files;
    const file = choices[Math.floor(Math.random() * choices.length)];
    this.lastFile.set(bank, file);
    return file;
  }

  private record(bank: BankName, file: string): void {
    this.debug.playedCount[bank] = (this.debug.playedCount[bank] ?? 0) + 1;
    this.debug.recent.push(file);
    if (this.debug.recent.length > RECENT_LIMIT) this.debug.recent.shift();
  }

  private async loadBanks(): Promise<void> {
    const banks: Bank[] = Object.values(BANKS);
    for (const file of banks.filter((bank) => bank.synth).flatMap((bank) => bank.files)) this.render(file);
    const need = (bank: Bank): number => (AT_CURTAIN.some((name) => BANKS[name] === bank) ? NEED.opening : NEED.sounds);
    await Promise.all(banks.filter((bank) => !bank.synth).flatMap((bank) => bank.files.map((file) => this.decode(file, `sfx/${file}`, need(bank)))));
  }

  /** Renders a code-made sound into a buffer under the file's name. */
  private render(file: string): void {
    const samples = renderSynth(file, this.context.sampleRate);
    if (!samples) {
      this.debug.failed.push(file);
      return;
    }
    const buffer = this.context.createBuffer(1, samples.length, this.context.sampleRate);
    buffer.copyToChannel(new Float32Array(samples), 0);
    this.buffers.set(file, buffer);
    this.debug.durations[file] = buffer.duration;
  }
}

const soundFile = (path: string): string => `audio/${path}.mp3`;

/** A sound that never stops, and the three things about it that change: how loud, how muffled, from which side. */
export interface Loop { readonly fader: GainNode; readonly air: BiquadFilterNode; readonly panner: StereoPannerNode }
