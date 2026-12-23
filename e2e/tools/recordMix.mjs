// Records what the game sends to the speakers, so the mix can be measured (headless runs cannot be heard).
// installRecorder(page) once the game has booted; then recordMix(page, seconds, file) writes a stereo WAV and
// measureMix(file) reads its loudness and true peak with ffmpeg. A bus of the desk ('music', 'sfx' …) can be recorded
// beside the whole mix by naming it: that is its level before the limiter and the player's volume.
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

/** Taps the whole mix and any `buses`. The game makes its AudioContext as it loads, so its own last node is tapped. */
export function installRecorder(page, buses = []) {
  return page.evaluate(async (buses) => {
    const { mix, ...desk } = window.__khanjar.audio.taps;
    const context = mix.context;
    const worklet = `registerProcessor('tap', class extends AudioWorkletProcessor {
      process([input]) { this.port.postMessage(input.map((c) => c.slice())); return true; } });`;
    await context.audioWorklet.addModule(URL.createObjectURL(new Blob([worklet], { type: 'application/javascript' })));
    window.__tap = { on: false, rate: context.sampleRate, chunks: { mix: [] } };
    for (const [name, from] of [['mix', mix], ...buses.map((bus) => [bus, desk[bus]])]) {
      window.__tap.chunks[name] = [];
      const node = new AudioWorkletNode(context, 'tap', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' });
      node.port.onmessage = (e) => { if (window.__tap.on) window.__tap.chunks[name].push(e.data); };
      from.connect(node);
    }
  }, buses);
}

export const startRecording = (page) => page.evaluate(() => {
  for (const name of Object.keys(window.__tap.chunks)) window.__tap.chunks[name] = [];
  window.__tap.on = true;
});

/** Writes what `tap` has recorded since `startRecording` to `file` (16-bit stereo WAV); returns its length in seconds. */
export async function stopRecording(page, file, tap = 'mix') {
  const { data, rate } = await page.evaluate((tap) => {
    const { chunks: all, rate } = window.__tap;
    window.__tap.on = false;
    const chunks = all[tap];
    const pcm = new Int16Array(chunks.length * 128 * 2);
    chunks.forEach((c, n) => {
      if (!c.length) return; // nothing was connected in that instant: silence
      for (let i = 0; i < 128; i++) {
        for (const ch of [0, 1]) pcm[(n * 128 + i) * 2 + ch] = Math.max(-1, Math.min(1, (c[ch] ?? c[0])[i])) * 32767;
      }
    });
    const bytes = new Uint8Array(pcm.buffer);
    let text = '';
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return { data: btoa(text), rate };
  }, tap);
  const pcm = Buffer.from(data, 'base64');
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22); head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
  writeFileSync(file, Buffer.concat([head, pcm]));
  return pcm.length / 4 / rate;
}

export async function recordMix(page, seconds, file) {
  await startRecording(page);
  await page.waitForTimeout(seconds * 1000);
  return stopRecording(page, file);
}

export function hasFfmpeg() {
  return spawnSync('ffmpeg', ['-version']).status === 0;
}

/** Integrated loudness (LUFS), loudest 0.4 s (momentary), loudness range and true peak (dBTP) of a recording. */
export function measureMix(file) {
  const { stderr } = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const summary = stderr.slice(stderr.lastIndexOf('Summary:'));
  const read = (label) => Number(new RegExp(`${label}:\\s+(-?[\\d.]+|-inf)`).exec(summary)?.[1] ?? NaN);
  const momentary = [...stderr.matchAll(/ M:\s*(-?[\d.]+)/g)].map((m) => Number(m[1]));
  return { integrated: read('I'), range: read('LRA'), peak: read('Peak'), momentary: Math.max(...momentary) };
}

/** Writes a spectrogram picture of a recording, for spotting harsh or missing bands by eye. */
export function spectrogram(file, png) {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-lavfi', 'showspectrumpic=s=1400x420:legend=0:scale=log:fscale=log', png]);
}
