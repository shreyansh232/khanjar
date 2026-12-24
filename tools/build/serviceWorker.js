// Keeps the game on the player's own machine after his first visit, so the next one starts without the network.
// The build puts two lines before this: VERSION, and FILES, every address the game can ask for (gameAssets.ts).
// All but the page itself have a hash of their content in the name, so a kept file is never out of date, and whichever
// page is served, old or new, leads only to files of its own: two versions cannot mix.
/* global VERSION, FILES */
const CACHE = `khanjar-${VERSION}`;
const PAGE = './';
/** How long (ms) to ask for a newer page before opening the kept one. */
const PATIENCE = 1500;
const AT_ONCE = 4;

self.addEventListener('install', (event) => event.waitUntil(keepAll()));
self.addEventListener('activate', (event) => event.waitUntil(forgetOthers()));
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(request.mode === 'navigate' ? page(request) : file(request));
});

/** Fetches what is not kept yet. What the game has just loaded comes out of the browser's own cache. */
async function keepAll() {
  const cache = await caches.open(CACHE);
  await cache.add(new Request(PAGE, { cache: 'no-cache' }));
  const missing = [...FILES];
  const fetchNext = async () => {
    for (let path = missing.pop(); path; path = missing.pop()) {
      const kept = await caches.match(path);
      if (kept) await cache.put(path, kept);
      else await cache.add(new Request(path, { cache: 'force-cache' }));
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, fetchNext));
}

/** This runs once no page of the older version is open any more. */
async function forgetOthers() {
  for (const name of await caches.keys()) if (name.startsWith('khanjar-') && name !== CACHE) await caches.delete(name);
}

/** The newest page if the network answers soon, else the kept one. */
async function page(request) {
  const kept = await (await caches.open(CACHE)).match(PAGE);
  if (!kept) return fetch(request);
  try {
    const fresh = await fetch(request, { signal: AbortSignal.timeout(PATIENCE) });
    return fresh.ok || fresh.type === 'opaqueredirect' ? fresh : kept;
  } catch {
    return kept;
  }
}

async function file(request) {
  const kept = await (await caches.open(CACHE)).match(request.url);
  if (!kept) return fetch(request);
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') ?? '');
  return range ? part(kept, Number(range[1]), range[2]) : kept;
}

/** The piece of a sound that a player asked for; Safari plays nothing that is not answered in pieces. */
async function part(kept, from, to) {
  const whole = await kept.blob();
  const end = Math.min(to ? Number(to) : Infinity, whole.size - 1);
  return new Response(whole.slice(from, end + 1), {
    status: 206,
    headers: { 'content-type': kept.headers.get('content-type') ?? '', 'content-range': `bytes ${from}-${end}/${whole.size}`, 'accept-ranges': 'bytes' },
  });
}
