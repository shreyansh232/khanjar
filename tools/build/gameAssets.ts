// What a production build does with public/: puts a hash of its content in the name of every file the game fetches, and
// tells the game each name and size. A name then stands for one content for ever, so browsers may keep it, and an old
// game can never be handed a new game's file. While developing, the originals are served as they are.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

/** The module by which the game learns them: path under public/assets → [path under dist/assets, bytes]. */
const TABLE = 'virtual:game-files';
const FETCHED = 'assets/';
/** Files that lie among the assets for people, not for the game. */
const PAPERS = new Set(['.md', '.txt']);

interface Packed { readonly table: Record<string, readonly [name: string, bytes: number]>; readonly contents: ReadonlyMap<string, Uint8Array> }

export function gameAssets(): Plugin {
  let config: ResolvedConfig;
  let packed: Packed | undefined;
  return {
    name: 'game-assets',
    config: (_, { command }) => (command === 'build' ? { build: { copyPublicDir: false } } : undefined),
    configResolved(resolved) { config = resolved; },
    resolveId: (id) => (id === TABLE ? `\0${TABLE}` : undefined),
    load(id) {
      if (id !== `\0${TABLE}`) return undefined;
      if (config.command !== 'build') return 'export default {};';
      packed ??= pack(config.publicDir);
      return `export default ${JSON.stringify(packed.table)};`;
    },
    generateBundle() {
      // A worker is a bundle of its own, and has none of this.
      for (const [fileName, source] of packed?.contents ?? []) this.emitFile({ type: 'asset', fileName, source });
    },
  };
}

function pack(folder: string): Packed {
  const table: Record<string, readonly [string, number]> = {};
  const contents = new Map<string, Uint8Array>();
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name.startsWith('.')) continue;
    const full = join(entry.parentPath, entry.name);
    const path = full.slice(folder.length + 1).replaceAll('\\', '/');
    const [bytes, kind] = [readFileSync(full), extname(path)];
    if (!path.startsWith(FETCHED) || PAPERS.has(kind)) {
      contents.set(path, bytes);
      continue;
    }
    const hash = createHash('sha256').update(bytes).digest('base64url').slice(0, 10);
    const hashed = `${path.slice(0, -kind.length)}-${hash}${kind}`;
    table[path.slice(FETCHED.length)] = [hashed.slice(FETCHED.length), bytes.length];
    contents.set(hashed, bytes);
  }
  return { table, contents };
}
