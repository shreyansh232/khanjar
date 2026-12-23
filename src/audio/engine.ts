// Web Audio engine: buses into a master compressor, decoded sound banks, and positional one-shots
// with random variation and a per-bank polyphony cap. Everything is a silent no-op until `unlock`.
import type { Point } from '../core/events';
import { type Bank, BANKS, type BankName } from './banks';
import { spatialize, vary, type Listener } from './mix';
import { renderSynth } from './synth';

export type Bus = 'sfx' | 'ambience' | 'music';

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
}

const SFX_URL = `${import.meta.env.BASE_URL}assets/audio/sfx/`;
const RECENT_LIMIT = 24;

export class AudioEngine {
  readonly debug: AudioDebug;
  private ctx: AudioContext | null = null;
  private buses: Record<Bus, GainNode> | null = null;
  private ready = false;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly voices = new Map<BankName, number>();
  private readonly lastFile = new Map<BankName, string>();

  constructor(private readonly listener: () => Listener) {
    const state = (): string => this.ctx?.state ?? 'none';
    const voices = (): Map<BankName, number> => this.voices;
    this.debug = {
      playedCount: {},
      get contextState() { return state(); },
      durations: {},
      failed: [],
      levels: {},
      recent: [],
      get voices() { return [...voices().values()].reduce((n, v) => n + v, 0); },
    };
  }

  get context(): AudioContext | null { return this.ctx; }

  /** Creates and resumes the context (call from a user gesture) and loads every bank. Safe to repeat. */
  async unlock(): Promise<AudioContext> {
    if (this.ctx) {
      await this.ctx.resume(); // an earlier gesture (e.g. a bare Shift) may not have counted
      return this.ctx;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    const master = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();
    master.connect(compressor).connect(ctx.destination);
    const bus = (gain: number): GainNode => {
      const node = ctx.createGain();
      node.gain.value = gain;
      node.connect(master);
      return node;
    };
    this.buses = { sfx: bus(1), ambience: bus(0.8), music: bus(0.7) };
    await ctx.resume();
    await this.loadBanks();
    this.ready = true;
    return ctx;
  }

  /** Connects a node into a bus (ambience and music layers). */
  connect(node: AudioNode, bus: Bus): void {
    if (this.buses) node.connect(this.buses[bus]);
  }

  async decode(name: string, url: string): Promise<AudioBuffer | null> {
    if (!this.ctx) return null;
    try {
      const response = await fetch(url);
      const buffer = await this.ctx.decodeAudioData(await response.arrayBuffer());
      this.buffers.set(name, buffer);
      this.debug.durations[name] = buffer.duration;
      return buffer;
    } catch {
      this.debug.failed.push(name);
      return null;
    }
  }

  /** Plays one random variant from a bank (never the same file twice running). */
  play(bank: BankName, opts: PlayOpts = {}): void {
    const ctx = this.ctx;
    const buses = this.buses;
    if (!ctx || !buses || !this.ready || ctx.state !== 'running') return;
    if ((this.voices.get(bank) ?? 0) >= BANKS[bank].cap) return;
    const placement = opts.at ? spatialize(this.listener(), opts.at, opts.minDistance) : { gain: 1, pan: 0 };
    if (placement.gain <= 0.01) return;
    const file = this.pick(bank);
    const buffer = this.buffers.get(file);
    if (!buffer) return;

    const variation = vary(Math.random);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = (opts.rate ?? 1) * variation.rate;
    const gain = ctx.createGain();
    gain.gain.value = (opts.gain ?? 1) * BANKS[bank].gain * variation.gain * placement.gain;
    const panner = ctx.createStereoPanner();
    panner.pan.value = placement.pan;
    source.connect(gain).connect(panner).connect(buses.sfx);

    this.voices.set(bank, (this.voices.get(bank) ?? 0) + 1);
    source.onended = () => {
      this.voices.set(bank, (this.voices.get(bank) ?? 1) - 1);
      source.disconnect();
      gain.disconnect();
      panner.disconnect();
    };
    source.start(ctx.currentTime + (opts.delay ?? 0));
    this.record(bank, file);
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
    const files = banks.filter((bank) => !bank.synth).flatMap((bank) => bank.files);
    for (const file of banks.filter((bank) => bank.synth).flatMap((bank) => bank.files)) this.render(file);
    await Promise.all(files.map((file) => this.decode(file, `${SFX_URL}${file}.mp3`)));
  }

  /** Renders a code-made sound into a buffer under the file's name. */
  private render(file: string): void {
    if (!this.ctx) return;
    const samples = renderSynth(file, this.ctx.sampleRate);
    if (!samples) {
      this.debug.failed.push(file);
      return;
    }
    const buffer = this.ctx.createBuffer(1, samples.length, this.ctx.sampleRate);
    buffer.copyToChannel(new Float32Array(samples), 0);
    this.buffers.set(file, buffer);
    this.debug.durations[file] = buffer.duration;
  }

  /** A looping decoded buffer routed through its own gain node. */
  loop(name: string, bus: Bus): GainNode | null {
    const buffer = this.buffers.get(name);
    if (!this.ctx || !buffer) return null;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain);
    this.connect(gain, bus);
    source.start();
    return gain;
  }

  /** A long looping file streamed through an <audio> element, so it isn't decoded into memory. */
  stream(url: string, bus: Bus): GainNode | null {
    if (!this.ctx) return null;
    const element = new Audio(url);
    element.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    this.ctx.createMediaElementSource(element).connect(gain);
    this.connect(gain, bus);
    void element.play().catch(() => this.debug.failed.push(url));
    return gain;
  }
}
