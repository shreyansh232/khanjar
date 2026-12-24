import { describe, expect, it, vi } from 'vitest';
import { startWorker } from './worker';

describe('startWorker', () => {
  it('tells of a refusal, but only once the asker has got its answer', async () => {
    const failed = vi.fn();
    expect(startWorker(() => { throw new Error('no workers here'); }, failed)).toBeNull();
    expect(failed).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(failed).toHaveBeenCalledWith('Error: no workers here');
  });

  it('ends a worker that breaks down, and tells of it', () => {
    const failed = vi.fn();
    const pretend = { onerror: null, terminate: vi.fn() } as unknown as Worker;
    expect(startWorker(() => pretend, failed)).toBe(pretend);
    const event = { message: 'out of memory', preventDefault: vi.fn() } as unknown as ErrorEvent;
    pretend.onerror!(event);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(pretend.terminate).toHaveBeenCalled();
    expect(failed).toHaveBeenCalledWith('out of memory');
  });
});
