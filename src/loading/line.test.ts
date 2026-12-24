import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Line = typeof import('./line');

/** What the build would tell of the files: their names are as they were, their sizes are these. */
const SIZES: Record<string, number> = { a: 60, b: 40 };
vi.mock('./files', () => ({ assetUrl: (path: string) => path, assetBytes: (path: string) => SIZES[path] ?? 0 }));

/** Answers to each request, in the test's own time. */
let asked: { url: string; answer: (response: Partial<Response> | Error) => void }[];
let line: Line;

const ok = { ok: true, status: 200, headers: new Headers(), body: null, arrayBuffer: () => Promise.resolve(new ArrayBuffer(1)) };
/** An answer that comes in pieces, which the test sends; `drop` breaks it off. */
function inPieces(): { answer: Partial<Response>; send: (bytes: number[]) => void; end: () => void; drop: () => void } {
  let line!: ReadableStreamDefaultController<Uint8Array<ArrayBuffer>>;
  const body = new ReadableStream<Uint8Array<ArrayBuffer>>({ start: (controller) => { line = controller; } });
  return {
    answer: { ok: true, status: 200, headers: new Headers(), body },
    send: (bytes) => line.enqueue(Uint8Array.from(bytes)), end: () => line.close(), drop: () => line.error(new Error('dropped')),
  };
}
const urls = (): string[] => asked.map(({ url }) => url);
/** Lets everything that waits on answered promises go on. */
const settle = (): Promise<unknown> => vi.advanceTimersByTimeAsync(0);

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  asked = [];
  vi.stubGlobal('fetch', (url: string) => new Promise((resolve, reject) => {
    asked.push({ url, answer: (r) => (r instanceof Error ? reject(r) : resolve(r)) });
  }));
  line = await import('./line');
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('fetchFile', () => {
  it('asks for a few at a time, and for what is needed soonest next', async () => {
    for (let i = 0; i < 6; i++) void line.fetchFile(`first${i}`, 500);
    void line.fetchFile('far', 200);
    void line.fetchFile('near', 10);
    expect(asked).toHaveLength(6);
    asked[0].answer(ok);
    await settle();
    expect(urls().slice(6)).toEqual(['near']);
  });

  it('follows a new order for what still waits, but never holds the opening back', async () => {
    for (let i = 0; i < 6; i++) void line.fetchFile(`first${i}`, 500);
    void line.fetchFile('door', line.NEED.opening);
    void line.fetchFile('east', 20);
    void line.fetchFile('west', 30);
    line.reorder((url) => ({ door: 900, east: 90, west: 9 })[url]);
    for (let i = 0; i < 3; i++) asked[i].answer(ok);
    await settle();
    expect(urls().slice(6)).toEqual(['door', 'west', 'east']);
  });

  it('asks again when the line drops, and gives up in the end', async () => {
    const got = line.fetchFile('wall', 0);
    asked[0].answer(new Error('dropped'));
    await vi.advanceTimersByTimeAsync(5000);
    expect(asked).toHaveLength(2);
    asked[1].answer(ok);
    expect((await got).byteLength).toBe(1);

    const never = line.fetchFile('sea', 0);
    const failed = expect(never).rejects.toThrow('dropped');
    for (let i = 2; i < 6; i++) { asked[i].answer(new Error('dropped')); await vi.advanceTimersByTimeAsync(5000); }
    await failed;
    expect(asked).toHaveLength(6);
  });

  it('does not ask again for a file that is not there', async () => {
    const missing = expect(line.fetchFile('ghost', 0)).rejects.toThrow('404');
    asked[0].answer({ ok: false, status: 404 });
    await missing;
    await vi.advanceTimersByTimeAsync(5000);
    expect(asked).toHaveLength(1);
  });

  it('puts a file together from its pieces', async () => {
    const got = line.fetchFile('a', 0);
    const { answer, send, end } = inPieces();
    asked[0].answer(answer);
    send([1, 2]);
    send([3]);
    end();
    expect([...new Uint8Array(await got)]).toEqual([1, 2, 3]);
  });

  it('counts the bytes of the opening as they come, and takes back those of a broken answer', async () => {
    vi.stubGlobal('performance', { getEntriesByType: () => [{ encodedBodySize: 100 }] }); // the game's own code
    const shares: number[] = [];
    line.watchOpening((share) => shares.push(share));
    for (const path of ['a', 'b']) void line.fetchFile(path, line.NEED.opening);
    void line.fetchFile('later', 300);
    const first = inPieces();
    asked[0].answer(first.answer);
    first.send(Array<number>(20).fill(0));
    await settle();
    expect(shares).toEqual([120 / 200]);
    first.drop();
    await vi.advanceTimersByTimeAsync(400);
    const again = inPieces();
    asked[3].answer(again.answer);
    again.send(Array<number>(60).fill(0));
    await settle();
    expect(shares.at(-1)).toBe(160 / 200);
    const late = inPieces();
    asked[2].answer(late.answer);
    late.send(Array<number>(50).fill(0));
    await settle();
    expect(shares.at(-1)).toBe(160 / 200);
  });
});
