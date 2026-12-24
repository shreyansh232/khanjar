// Everything the game fetches goes out through one queue, a few files at a time, whatever is needed soonest first. Left
// to itself a browser asks for all of it at once, and the title waits for a stone at the far end of the city.
import { assetBytes, assetUrl } from './files';

/** How soon something is needed; the smaller, the sooner. What stands in the world counts by its distance (m) from the start. */
export const NEED = { opening: 0, sounds: 60, unknown: 1000 } as const;

/** Files under way at once: enough to keep a line full over short pauses, few enough that order means something. */
const AT_ONCE = 6;
/** Waits (ms) before asking again when the line drops. */
const TRY_AGAIN = [400, 1200, 3000] as const;

interface Errand {
  readonly path: string;
  need: number;
  readonly resolve: (bytes: ArrayBuffer) => void;
  readonly reject: (reason: unknown) => void;
}

const waiting: Errand[] = [];
let underWay = 0;
/** Bytes the opening needs, and how many of them have come. */
const opening = { needed: 0, come: 0 };
let report: (share: number) => void = () => undefined;

/** The bytes of the file `path` under public/assets, once its turn has come. */
export function fetchFile(path: string, need: number): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    if (need === NEED.opening) opening.needed += assetBytes(path);
    waiting.push({ path, need, resolve, reject });
    send();
  });
}

/** Moves files that are still waiting forward or back; `need` leaves one where it is by answering undefined. */
export function reorder(need: (path: string) => number | undefined): void {
  for (const errand of waiting) if (errand.need !== NEED.opening) errand.need = need(errand.path) ?? errand.need;
}

/** Tells `listener` how much of what the opening needs has come, 0..1. What the page has fetched so far, the game's own code, is part of it. */
export function watchOpening(listener: (share: number) => void): void {
  const code = performance.getEntriesByType('resource').reduce((sum, entry) => sum + (entry as PerformanceResourceTiming).encodedBodySize, 0);
  opening.needed += code;
  opening.come += code;
  report = listener;
}

function send(): void {
  while (underWay < AT_ONCE && waiting.length) {
    const next = waiting.reduce((best, errand, i) => (errand.need < waiting[best].need ? i : best), 0);
    const [{ path, need, resolve, reject }] = waiting.splice(next, 1);
    underWay++;
    void insist(path, need === NEED.opening).then(resolve, reject).finally(() => {
      underWay--;
      send();
    });
  }
}

/** Asks again when the line drops, but not when the server answers that there is no such file. */
async function insist(path: string, counts: boolean): Promise<ArrayBuffer> {
  for (let attempt = 0; ; attempt++) {
    let come = 0;
    const count = (bytes: number): void => {
      if (!counts) return;
      come += bytes;
      opening.come += bytes;
      if (opening.needed > 0) report(Math.min(1, opening.come / opening.needed));
    };
    try {
      const answer = await fetch(assetUrl(path), { priority: counts ? 'high' : 'auto' });
      if (answer.ok) {
        if (counts && !assetBytes(path)) opening.needed += Number(answer.headers.get('content-length'));
        return await read(answer, count);
      }
      if (answer.status < 500 || attempt === TRY_AGAIN.length) throw new Missing(`${path}: ${answer.status}`);
    } catch (err) {
      opening.come -= come;
      if (err instanceof Missing || attempt === TRY_AGAIN.length) throw err;
    }
    await new Promise((resume) => { setTimeout(resume, TRY_AGAIN[attempt]); });
  }
}

/** The whole answer, and word of each piece as it comes. */
async function read(answer: Response, count: (bytes: number) => void): Promise<ArrayBuffer> {
  if (!answer.body) return answer.arrayBuffer();
  const pieces: Uint8Array[] = [];
  const reader = answer.body.getReader();
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    pieces.push(part.value);
    count(part.value.length);
  }
  const whole = new Uint8Array(pieces.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const piece of pieces) {
    whole.set(piece, at);
    at += piece.length;
  }
  return whole.buffer;
}

class Missing extends Error {}
