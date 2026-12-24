import type { WebGLRenderer } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runFrames } from './frameLoop';
import { frameTime } from './frameTime';

/** A screen that shows a frame when told to. */
function screen(): { renderer: WebGLRenderer; beat(at: number): void } {
  let loop = (): void => undefined;
  const timeline = { currentTime: 0 };
  vi.stubGlobal('document', { timeline });
  return {
    renderer: { setAnimationLoop: (f: () => void) => { loop = f; } } as unknown as WebGLRenderer,
    beat: (at) => { timeline.currentTime = at; loop(); },
  };
}
const messages = (): Promise<void> => new Promise((done) => setTimeout(done, 5));

describe('runFrames', () => {
  let log: string[];
  const frame = {
    step: () => log.push(`step ${frameTime()}`),
    drawAhead: () => log.push('draw'),
    show: () => log.push(`show ${frameTime()}`),
  };
  beforeEach(() => { log = []; });
  afterEach(() => vi.unstubAllGlobals());

  it('moves the game on and shows it within one frame', () => {
    const { renderer, beat } = screen();
    runFrames(renderer, frame, false);
    beat(16);
    beat(33);
    expect(log).toEqual(['step 16', 'show 16', 'step 33', 'show 33']);
  });

  it('works out and draws the next frame once this one is shown, by the time of this one', async () => {
    const { renderer, beat } = screen();
    runFrames(renderer, frame, true);
    beat(16);
    expect(log).toEqual(['show 16']);
    (document.timeline as { currentTime: number }).currentTime = 21; // the clock has gone on, the beat has not
    await messages();
    expect(log.splice(0)).toEqual(['show 16', 'step 16', 'draw']);
    beat(33);
    await messages();
    expect(log).toEqual(['show 33', 'step 33', 'draw']);
  });

  it('moves on once a frame, also when the next one comes before the work was begun', async () => {
    const { renderer, beat } = screen();
    runFrames(renderer, frame, true);
    beat(16);
    beat(33);
    await messages();
    expect(log).toEqual(['show 16', 'step 16', 'draw', 'show 33', 'step 33', 'draw']);
  });
});
