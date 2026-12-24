// What a production build does with public/: packs the models, puts a hash of its content in the name of every file the
// game fetches, and tells the game each name and size. A name then stands for one content for ever, so browsers may keep it, and an old
// game can never be handed a new game's file. It also writes the service worker that keeps them all for the next visit.
// While developing, the originals are served as they are, and nothing is kept.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';
import { packModel } from './packModel.ts';

/** The module by which the game learns them: path under public/assets → [path under dist/assets, bytes]. */
const TABLE = 'virtual:game-files';
const FETCHED = 'assets/';
/** Files that lie among the assets for people, not for the game. */
const PAPERS = new Set(['.md', '.txt']);

interface Packed { readonly table: Record<string, readonly [name: string, bytes: number]>; readonly contents: ReadonlyMap<string, Uint8Array> }

export function gameAssets(): Plugin {
  let config: ResolvedConfig;
  let packed: Promise<Packed> | undefined;
  return {
    name: 'game-assets',
    enforce: 'post', // so that everything the game is made of is there to be listed
    config: (_, { command }) => (command === 'build' ? { build: { copyPublicDir: false } } : undefined),
    configResolved(resolved) { config = resolved; },
    resolveId: (id) => (id === TABLE ? `\0${TABLE}` : undefined),
    async load(id) {
      if (id !== `\0${TABLE}`) return undefined;
      if (config.command !== 'build') return 'export default {};';
      packed ??= pack(config.publicDir);
      return `export default ${JSON.stringify((await packed).table)};`;
    },
    async generateBundle(_, bundle) {
      if (!packed) return; // a worker is a bundle of its own, and has none of this
      const { table, contents } = await packed;
      for (const [fileName, source] of contents) this.emitFile({ type: 'asset', fileName, source });
      const code = Object.keys(bundle).filter((name) => name.startsWith(FETCHED) && !contents.has(name));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: serviceWorker([...code, ...Object.values(table).map(([name]) => FETCHED + name)]) });
    },
  };
}

/** For the workers, which share the game's code but fetch nothing: the same module, with no files in it. */
export function noAssets(): Plugin {
  return {
    name: 'no-assets',
    resolveId: (id) => (id === TABLE ? `\0${TABLE}` : undefined),
    load: (id) => (id === `\0${TABLE}` ? 'export default {};' : undefined),
  };
}

/** The keeper of the game (serviceWorker.js) with the list of what it keeps. A new list makes a new version. */
function serviceWorker(files: readonly string[]): string {
  const list = JSON.stringify([...files].sort());
  const version = hashOf(Buffer.from(list));
  return `const VERSION = '${version}';\nconst FILES = ${list};\n${readFileSync(new URL('./serviceWorker.js', import.meta.url), 'utf8')}`;
}

function hashOf(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('base64url').slice(0, 10);
}

async function pack(folder: string): Promise<Packed> {
  const table: Record<string, readonly [string, number]> = {};
  const contents = new Map<string, Uint8Array>();
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name.startsWith('.')) continue;
    const full = join(entry.parentPath, entry.name);
    const path = full.slice(folder.length + 1).replaceAll('\\', '/');
    const [plain, kind] = [readFileSync(full), extname(path)];
    if (!path.startsWith(FETCHED) || PAPERS.has(kind)) {
      contents.set(path, plain);
      continue;
    }
    const bytes = kind === '.glb' ? await packModel(plain) : plain;
    const hashed = `${path.slice(0, -kind.length)}-${hashOf(bytes)}${kind}`;
    table[path.slice(FETCHED.length)] = [hashed.slice(FETCHED.length), bytes.length];
    contents.set(hashed, bytes);
  }
  return { table, contents };
}
