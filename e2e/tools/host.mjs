// Serves a production build the way a web host would, over a line of a chosen speed: compressed text, long-lived
// hashed files, byte ranges for sound, and one shared budget of bytes a second for every connection and worker.
import { once } from 'node:events';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { brotliCompressSync, constants } from 'node:zlib';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.ktx2': 'image/ktx2',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};
/** What hosts compress on the way out; models, pictures and sound go as they are. */
const SQUEEZED = new Set(['.html', '.js', '.css', '.json', '.svg', '.wasm', '.webmanifest']);
const CHUNK = 16 * 1024;

/**
 * @param {string} root the build
 * @param {{ mbit?: number, latency?: number }} line megabits a second (0: as fast as it goes) and ms before each answer
 */
export async function host(root, { mbit = 0, latency = 0 } = {}) {
  const perByte = mbit ? 8 / (mbit * 1000) : 0; // ms
  let lineFree = 0;
  let offline = false;
  let folder = root;
  /** Every answer: path, bytes on the line, and when (epoch ms) each was asked for and finished. */
  const sent = [];
  const squeezed = new Map();

  const load = async (path) => {
    const raw = await readFile(path);
    if (!SQUEEZED.has(extname(path))) return { body: raw };
    if (!squeezed.has(path)) squeezed.set(path, brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }));
    return { body: squeezed.get(path), encoding: 'br' };
  };
  const send = async (res, body, entry) => {
    const closed = once(res, 'close');
    for (let at = 0; at < body.length && !res.destroyed; at += CHUNK) {
      const part = body.subarray(at, at + CHUNK);
      if (perByte) {
        lineFree = Math.max(performance.now(), lineFree) + part.length * perByte;
        await sleep(Math.max(0, lineFree - performance.now()));
      }
      if (!res.write(part)) await Promise.race([once(res, 'drain'), closed]);
      entry.bytes += part.length;
      entry.done = Date.now();
    }
    res.end();
  };

  const server = createServer(async (req, res) => {
    if (offline) return void req.socket.destroy();
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const file = join(folder, path.endsWith('/') ? `${path}index.html` : path);
    const entry = { path, status: 200, bytes: 0, asked: Date.now(), done: Date.now() };
    sent.push(entry);
    if (latency) await sleep(latency);
    const info = await stat(file).catch(() => null);
    if (!file.startsWith(folder) || !info?.isFile()) {
      entry.status = 404;
      return void res.writeHead(404).end();
    }
    const { body, encoding } = await load(file);
    const etag = `"${info.size.toString(36)}-${Math.round(info.mtimeMs).toString(36)}"`;
    const headers = {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream', etag, 'accept-ranges': 'bytes',
      // Vite and our build put a hash in every name that may be kept for ever.
      'cache-control': /-[\w-]{8,}\.\w+$/.test(file) ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate',
      ...(encoding && { 'content-encoding': encoding }),
    };
    if (req.headers['if-none-match'] === etag) {
      entry.status = 304;
      return void res.writeHead(304, headers).end();
    }
    const range = !encoding && /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    if (range) {
      const [from, to] = [Number(range[1]), range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1];
      res.writeHead(206, { ...headers, 'content-range': `bytes ${from}-${to}/${body.length}`, 'content-length': to - from + 1 });
      return void (await send(res, body.subarray(from, to + 1), entry));
    }
    res.writeHead(200, { ...headers, 'content-length': body.length });
    await send(res, body, entry);
  });
  await new Promise((up) => server.listen(0, '127.0.0.1', up));
  return {
    url: `http://localhost:${server.address().port}/`,
    sent,
    /** Bytes that had left by `time` (epoch ms); an answer still on its way counts in proportion. */
    bytesBy: (time) => sent.reduce((sum, { bytes, asked, done }) => (
      sum + bytes * Math.min(1, Math.max(0, (time - asked) / Math.max(1, done - asked)))), 0),
    /** Cuts the line: every request fails from now on. */
    cut: (yes = true) => { offline = yes; if (yes) server.closeAllConnections(); },
    /** Serves another build from now on. */
    release: (next) => { folder = next; },
    close: () => { server.closeAllConnections(); return new Promise((down) => server.close(down)); },
  };
}
