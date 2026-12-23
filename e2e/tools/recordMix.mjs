// Records what the game sends to the speakers, so the mix can be measured (headless runs cannot be heard).
// installRecorder(page) before the first click; then recordMix(page, seconds, file) writes a stereo WAV and
// measureMix(file) reads its loudness and true peak with ffmpeg.
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

/** Taps every connection to the speakers. Must run before the game creates its AudioContext (its first gesture). */
export function installRecorder(page) {
  return page.evaluate(() => {
    const worklet = `registerProcessor('tap', class extends AudioWorkletProcessor {
      process([input]) { if (input.length) this.port.postMessage(input.map((c) => c.slice())); return true; } });`;
    const url = URL.createObjectURL(new Blob([worklet], { type: 'application/javascript' }));
    const connect = AudioNode.prototype.connect;
    window.__tap = { chunks: [], on: false, rate: 0 };
    AudioNode.prototype.connect = function patched(to, ...rest) {
      const out = connect.call(this, to, ...rest);
      if (to !== this.context.destination) return out;
      window.__tap.rate = this.context.sampleRate;
      this.context.audioWorklet.addModule(url).then(() => {
        const node = new AudioWorkletNode(this.context, 'tap', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' });
        node.port.onmessage = (e) => { if (window.__tap.on) window.__tap.chunks.push(e.data); };
        connect.call(this, node);
      });
      return out;
    };
  });
}

export const startRecording = (page) => page.evaluate(() => { window.__tap.chunks = []; window.__tap.on = true; });

/** Stops and writes what was recorded since `startRecording` to `file` (16-bit stereo WAV); returns its length in seconds. */
export async function stopRecording(page, file) {
  const { data, rate } = await page.evaluate(() => {
    const { chunks, rate } = window.__tap;
    window.__tap.on = false;
    const pcm = new Int16Array(chunks.length * 128 * 2);
    chunks.forEach((c, n) => {
      for (let i = 0; i < 128; i++) {
        for (const ch of [0, 1]) pcm[(n * 128 + i) * 2 + ch] = Math.max(-1, Math.min(1, (c[ch] ?? c[0])[i])) * 32767;
      }
    });
    const bytes = new Uint8Array(pcm.buffer);
    let text = '';
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return { data: btoa(text), rate };
  });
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
