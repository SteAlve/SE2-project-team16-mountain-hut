// MH-24 Identify overdue hikers: the repeater that runs the check of the hikes every minute (scheduler.js), with
// fake timers.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeRepeater } from '../src/scheduler.js';

const MINUTE_MS = 60 * 1000;
const time = () => new Date(Date.now()).toISOString().slice(11, 19);

// A task that stays running until it is let go.
const pending = () => {
  let release;
  const promise = new Promise((resolve) => { release = resolve; });
  return { promise, release };
};

describe('makeRepeater', () => {
  let repeater;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2090-07-17T10:00:30.000Z'));
  });

  afterEach(() => {
    repeater?.stop();
    repeater = undefined;
    vi.useRealTimers();
  });

  it('runs the task at once, then at second 1 of each minute', async () => {
    const runs = [];
    repeater = makeRepeater({ task: async () => { runs.push(time()); }, intervalMs: MINUTE_MS, onError: vi.fn() });

    repeater.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(runs).toEqual(['10:00:30']);

    await vi.advanceTimersByTimeAsync(30_999);
    expect(runs).toEqual(['10:00:30']);
    await vi.advanceTimersByTimeAsync(1);
    expect(runs).toEqual(['10:00:30', '10:01:01']);

    await vi.advanceTimersByTimeAsync(2 * MINUTE_MS);
    expect(runs).toEqual(['10:00:30', '10:01:01', '10:02:01', '10:03:01']);
  });

  it('reports a failed run to onError and goes on repeating', async () => {
    const error = new Error('database down');
    const task = vi.fn().mockRejectedValueOnce(error).mockResolvedValue(undefined);
    const onError = vi.fn();
    repeater = makeRepeater({ task, intervalMs: MINUTE_MS, onError });

    repeater.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(onError).toHaveBeenCalledWith(error);

    await vi.advanceTimersByTimeAsync(31_000);
    expect(task).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('skips a run while the previous one is still running', async () => {
    const slow = pending();
    const task = vi.fn().mockReturnValueOnce(slow.promise).mockResolvedValue(undefined);
    repeater = makeRepeater({ task, intervalMs: MINUTE_MS, onError: vi.fn() });

    repeater.start();
    await vi.advanceTimersByTimeAsync(31_000); // 10:01:01: the first run is not over
    expect(task).toHaveBeenCalledTimes(1);

    slow.release();
    await vi.advanceTimersByTimeAsync(MINUTE_MS); // 10:02:01
    expect(task).toHaveBeenCalledTimes(2);
  });

  it('runs once when it is started twice', async () => {
    const task = vi.fn().mockResolvedValue(undefined);
    repeater = makeRepeater({ task, intervalMs: MINUTE_MS, onError: vi.fn() });

    repeater.start();
    repeater.start();
    await vi.advanceTimersByTimeAsync(31_000);
    expect(task).toHaveBeenCalledTimes(2); // at once and at 10:01:01, not twice each
  });

  it('runs no more after stop, and starts again after a new start', async () => {
    const task = vi.fn().mockResolvedValue(undefined);
    repeater = makeRepeater({ task, intervalMs: MINUTE_MS, onError: vi.fn() });

    repeater.start();
    await vi.advanceTimersByTimeAsync(0);
    repeater.stop();
    await vi.advanceTimersByTimeAsync(5 * MINUTE_MS);
    expect(task).toHaveBeenCalledTimes(1);

    repeater.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(task).toHaveBeenCalledTimes(2);
  });

  it('does not plan a new run when it is stopped during a run', async () => {
    const slow = pending();
    const task = vi.fn().mockResolvedValueOnce(undefined).mockReturnValueOnce(slow.promise).mockResolvedValue(undefined);
    repeater = makeRepeater({ task, intervalMs: MINUTE_MS, onError: vi.fn() });

    repeater.start();
    await vi.advanceTimersByTimeAsync(31_000); // the run of 10:01:01 is going on
    expect(task).toHaveBeenCalledTimes(2);

    repeater.stop();
    slow.release();
    await vi.advanceTimersByTimeAsync(5 * MINUTE_MS);
    expect(task).toHaveBeenCalledTimes(2);
  });
});
