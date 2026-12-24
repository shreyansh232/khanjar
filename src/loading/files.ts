// Where the game's files are served. A build renames them after their content (tools/build/gameAssets.ts).
import table from 'virtual:game-files';

/** The address of the file `path` under public/assets. */
export function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}assets/${table[path]?.[0] ?? path}`;
}

/** Its size in bytes, or 0 while developing, when nobody has counted. */
export function assetBytes(path: string): number {
  return table[path]?.[1] ?? 0;
}
