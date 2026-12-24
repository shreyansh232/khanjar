// Turns a folder of filmed pictures (0000.jpg …) into videos and contact sheets.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const PICTURES = join(import.meta.dirname, 'frames.py');

/** `<stem>.mp4` at real speed and `<stem>-slow.mp4` at a quarter of it, from pictures taken 60 to the second. */
export function videos(folder, stem) {
  return [['', 60], ['-slow', 15]].map(([suffix, rate]) => {
    const file = `${stem}${suffix}.mp4`;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(rate), '-i', join(folder, '%04d.jpg'),
      '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', file]);
    return file;
  });
}

/** Runs frames.py; see there for the commands. */
export function pictures(...args) {
  execFileSync('python3', [PICTURES, ...args.map(String)]);
}
