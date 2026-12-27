// Sounds made in code (no sample files, so nothing to license): the bow's creak and twang, an arrow's whoosh
// and thud, a thrown knife's whirr and the ring of it sticking. Each renderer fills a mono Float32Array.

const TAU = Math.PI * 2;

/** Small deterministic noise source (mulberry32): the same seed always sounds the same. */
function noise(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

/** One-pole low-pass state: `cut` in Hz. */
function lowpass(rate: number): (x: number, cut: number) => number {
  let y = 0;
  return (x, cut) => {
    const k = 1 - Math.exp((-TAU * cut) / rate);
    y += (x - y) * k;
    return y;
  };
}

function buffer(seconds: number, rate: number, sample: (t: number, i: number) => number): Float32Array {
  const out = new Float32Array(Math.floor(seconds * rate));
  for (let i = 0; i < out.length; i++) out[i] = sample(i / rate, i);
  return out;
}

/** Scales to a peak of `peak` and fades the last few milliseconds so nothing clicks. */
function finish(data: Float32Array, rate: number, peak = 0.9): Float32Array {
  let max = 0;
  for (const v of data) max = Math.max(max, Math.abs(v));
  const gain = max > 0 ? peak / max : 0;
  const fade = Math.floor(rate * 0.01);
  for (let i = 0; i < data.length; i++) {
    const tail = Math.min(1, (data.length - i) / fade);
    data[i] *= gain * tail;
  }
  return data;
}

/** A bowstring and limbs creaking as the bow is drawn: stick-slip pulses speeding up, rising in pitch. */
export function bowDraw(rate: number, seed: number): Float32Array {
  const rand = noise(seed);
  const lp = lowpass(rate);
  let phase = 0;
  let pulse = 0;
  const data = buffer(1.0, rate, (t) => {
    const progress = t / 1.0;
    phase += (14 + 26 * progress + rand() * 4) / rate;
    if (phase >= 1) {
      phase -= 1;
      pulse = 0.6 + 0.4 * Math.abs(rand());
    }
    pulse *= Math.exp(-90 / rate);
    const ring = Math.sin(TAU * (150 + 160 * progress) * t) * pulse;
    const rasp = lp(rand(), 1400) * 0.25 * progress;
    const swell = Math.min(1, t / 0.12) * (0.5 + 0.5 * progress);
    return (ring + rasp) * swell;
  });
  return finish(data, rate, 0.8);
}

/** The string let go: a plucked twang that drops in pitch, over a short airy whoosh. */
export function arrowLoose(rate: number, seed: number): Float32Array {
  const rand = noise(seed);
  const lp = lowpass(rate);
  const data = buffer(0.55, rate, (t) => {
    const pitch = 190 * (1 + 0.18 * Math.exp(-t * 22));
    const twang = (Math.sin(TAU * pitch * t) + 0.5 * Math.sin(TAU * pitch * 2.01 * t)) * Math.exp(-t * 9);
    const click = rand() * Math.exp(-t * 400) * 0.6;
    const air = lp(rand(), 900 + 2400 * Math.exp(-t * 14)) * Math.exp(-t * 7) * 0.7;
    return twang * 0.6 + click + air;
  });
  return finish(data, rate, 0.85);
}

/** An arrow biting wood or earth: a short dull thunk with a hint of ring. */
export function arrowThud(rate: number, seed: number): Float32Array {
  const rand = noise(seed);
  const lp = lowpass(rate);
  const data = buffer(0.28, rate, (t) => {
    const body = Math.sin(TAU * (110 - 40 * t) * t) * Math.exp(-t * 28);
    const hit = lp(rand(), 1800) * Math.exp(-t * 60);
    const ring = Math.sin(TAU * (820 + seed * 60) * t) * Math.exp(-t * 55) * 0.25;
    return body * 0.9 + hit * 0.9 + ring;
  });
  return finish(data, rate, 0.85);
}

/** An arrow tearing past: rising then falling band of air. */
export function arrowWhiz(rate: number, seed: number): Float32Array {
  const rand = noise(seed);
  const lp = lowpass(rate);
  const lp2 = lowpass(rate);
  const data = buffer(0.4, rate, (t) => {
    const sweep = 700 + 2200 * Math.sin(Math.PI * (t / 0.4));
    const band = lp(rand(), sweep) - lp2(rand(), sweep * 0.35);
    return band * Math.sin(Math.PI * (t / 0.4)) ** 1.5;
  });
  return finish(data, rate, 0.7);
}

/** A knife whirring away: a quick, bright whoosh. */
export function knifeThrow(rate: number, seed: number): Float32Array {
  const rand = noise(seed);
  const lp = lowpass(rate);
  const lp2 = lowpass(rate);
  const data = buffer(0.3, rate, (t) => {
    const sweep = 3200 - 2200 * (t / 0.3);
    const band = lp(rand(), sweep) - lp2(rand(), sweep * 0.3);
    const flutter = 0.75 + 0.25 * Math.sin(TAU * 32 * t);
    return band * flutter * Math.sin(Math.PI * Math.min(1, (t / 0.3) ** 0.6));
  });
  return finish(data, rate, 0.8);
}

/** A knife sticking: a sharp thunk and the ring of the blade quivering. */
export function knifeStick(rate: number, seed: number): Float32Array {
  const rand = noise(seed);
  const lp = lowpass(rate);
  const data = buffer(0.4, rate, (t) => {
    const thunk = lp(rand(), 2600) * Math.exp(-t * 90);
    const body = Math.sin(TAU * 170 * t) * Math.exp(-t * 40) * 0.7;
    const ring = (Math.sin(TAU * (2300 + seed * 90) * t) + 0.4 * Math.sin(TAU * 3700 * t)) * Math.exp(-t * 14) * 0.3;
    return thunk + body + ring * (1 + 0.3 * Math.sin(TAU * 38 * t));
  });
  return finish(data, rate, 0.85);
}

/** The "an archer has you in his sights" cue: two quick rising blips with a hard edge, unlike any other sound. */
export function archerWarn(rate: number, seed: number): Float32Array {
  const rand = noise(seed);
  const data = buffer(0.42, rate, (t) => {
    const blip = (start: number, hz: number): number => {
      const u = t - start;
      if (u < 0 || u > 0.17) return 0;
      const env = Math.min(1, u / 0.008) * Math.exp(-u * 12);
      return (Math.sin(TAU * hz * (1 + u * 1.6) * u) + 0.35 * Math.sin(TAU * hz * 2.01 * u)) * env;
    };
    return blip(0, 620) + blip(0.2, 880) + rand() * 0.02;
  });
  return finish(data, rate, 0.85);
}

/** Crickets on a warm night, three seconds: two of them, each trilling at its own pitch and in its own time. */
export function cricket(rate: number, seed: number): Float32Array {
  const rand = noise(seed);
  const [near, far] = [{ hz: 4300, every: 0.62, late: 0 }, { hz: 3850, every: 0.83, late: 0.27 }];
  const chirp = (t: number, { hz, every, late }: typeof near): number => {
    const u = (t + late) % every;
    const pulse = Math.max(0, Math.sin(TAU * 27 * u)) ** 2;
    return u < 0.26 ? Math.sin(TAU * hz * t) * pulse * Math.sin((Math.PI * u) / 0.26) : 0;
  };
  const data = buffer(3, rate, (t) => {
    const swell = Math.min(1, t / 0.4, (3 - t) / 0.4);
    return (chirp(t, near) + 0.5 * chirp(t, far) + rand() * 0.004) * swell;
  });
  return finish(data, rate, 0.7);
}

/** A man's soft whistle: two notes, the second falling, with the breath in it. */
export function whistle(rate: number, seed: number): Float32Array {
  const rand = noise(seed);
  const lp = lowpass(rate);
  let phase = 0;
  const data = buffer(0.55, rate, (t) => {
    const second = t > 0.22;
    const u = second ? (t - 0.22) / 0.33 : t / 0.2;
    const hz = second ? 2100 - 500 * u : 1700 + 250 * u;
    phase += (hz * (1 + 0.004 * Math.sin(TAU * 7 * t))) / rate;
    const swell = Math.max(0, Math.sin(Math.PI * Math.min(1, u)));
    return (Math.sin(TAU * phase) + lp(rand(), 3000) * 0.12) * swell;
  });
  return finish(data, rate, 0.6);
}

type Renderer = (rate: number, seed: number) => Float32Array;
export const SYNTH: Readonly<Record<string, Renderer>> = {
  bow_draw: bowDraw, arrow_loose: arrowLoose, arrow_thud: arrowThud, arrow_whiz: arrowWhiz,
  knife_throw: knifeThrow, knife_stick: knifeStick, archer_warn: archerWarn, cricket, whistle,
};

/** Renders the file `stem_N` (variant N, 1-based) or a bare `stem`; null when no renderer matches. */
export function renderSynth(file: string, rate: number): Float32Array | null {
  const match = /^(.*?)(?:_(\d+))?$/.exec(file);
  const render = match ? SYNTH[match[1]] : undefined;
  return render ? render(rate, Number(match?.[2] ?? 1)) : null;
}
