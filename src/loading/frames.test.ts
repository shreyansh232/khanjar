import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inPieces, nextFrame } from './frames';

describe('waiting for the page', () => {
  const page = Object.assign(new EventTarget(), { hidden: false });
  const frames: (() => void)[] = [];

  beforeEach(() => {
    page.hidden = false;
    frames.length = 0;
    vi.stubGlobal('document', page);
    vi.stubGlobal('requestAnimationFrame', (then: () => void) => frames.push(then));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('goes by the frames', async () => {
    let gone = false;
    const waiting = nextFrame().then(() => { gone = true; });
    await new Promise((resolve) => { setTimeout(resolve, 5); });
    expect(gone).toBe(false);
    frames[0]();
    await waiting;
  });

  it('goes on in a hidden tab, which gets no frames and hardly any timers', async () => {
    vi.stubGlobal('setTimeout', () => { throw new Error('a timer'); });
    page.hidden = true;
    const done: number[] = [];
    await inPieces([1, 2, 3], (n) => { done.push(n); });
    expect(done).toEqual([1, 2, 3]);
    expect(frames).toEqual([]);
  });

  it('goes on when the tab is hidden while it waits', async () => {
    const waiting = nextFrame();
    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
    await waiting;
  });
});
