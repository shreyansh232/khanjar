// One echo for each kind of space, made in code, crossfaded as the listener walks from street to hall to tunnel.
import { ECHOES, impulse, type Space } from './acoustics';

/** Seconds for one space's echo to give way to the next. */
const CROSSFADE = 0.35;

export class Reverb {
  /** Sounds send into this; how much each sends is the sender's business. */
  readonly input: GainNode;
  private readonly rooms = new Map<Space, GainNode>();
  private current: Space | null = null;

  constructor(private readonly ctx: BaseAudioContext, private readonly output: AudioNode) {
    this.input = ctx.createGain();
  }

  get space(): Space | null { return this.current; }

  enter(space: Space): void {
    if (space === this.current) return;
    const now = this.ctx.currentTime;
    if (this.current) this.rooms.get(this.current)!.gain.setTargetAtTime(0, now, CROSSFADE);
    this.room(space).gain.setTargetAtTime(1, now, CROSSFADE);
    this.current = space;
  }

  private room(space: Space): GainNode {
    const made = this.rooms.get(space);
    if (made) return made;
    const { ctx } = this;
    const channels = [impulse(ECHOES[space], ctx.sampleRate, Math.random), impulse(ECHOES[space], ctx.sampleRate, Math.random)];
    const buffer = ctx.createBuffer(2, channels[0].length, ctx.sampleRate);
    channels.forEach((samples, i) => buffer.getChannelData(i).set(samples));
    const convolver = ctx.createConvolver();
    convolver.normalize = false; // impulses are already of equal energy
    convolver.buffer = buffer;
    const gate = ctx.createGain();
    gate.gain.value = 0;
    this.input.connect(gate).connect(convolver).connect(this.output);
    this.rooms.set(space, gate);
    return gate;
  }
}
