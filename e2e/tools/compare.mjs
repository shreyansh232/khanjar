// Today beside New: node e2e/tools/compare.mjs <scenario> <todayDir> <newDir> [--out=<dir>]
// Both folders hold what filmstrip.mjs made of the same scenario: same camera, same instants.
//   → compare-<scenario>.mp4, compare-<scenario>-slow.mp4 and compare-<scenario>.png (today above, new below).
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { SHOTS } from '../harness.mjs';
import { pictures, videos } from './encode.mjs';

const COLUMNS = 10;

const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
const [name, today, next] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!next) throw new Error('Usage: node e2e/tools/compare.mjs <scenario> <todayDir> <newDir> [--out=<dir>]');
const outDir = resolve(flags.find((f) => f.startsWith('--out='))?.slice(6) ?? SHOTS);
mkdirSync(outDir, { recursive: true });

const folders = [today, next].map((dir) => join(resolve(dir), `film-${name}`));
const stem = join(outDir, `compare-${name}`);
pictures('rows', `${stem}.png`, COLUMNS, ...folders);
const paired = mkdtempSync(join(tmpdir(), 'compare-'));
pictures('pair', paired, ...folders);
console.log([`${stem}.png`, ...videos(paired, stem)].join('\n'));
rmSync(paired, { recursive: true, force: true });
