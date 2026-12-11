/**
 * SCHEDULER: the only place that sets a timer. It repeats a task at the start of every interval (every
 * minute: at :00 of the clock, plus one second), so that the check of the overdue hikes (MH-24) has raised its
 * alerts just before the staff's browsers ask, a few seconds after each 5-minute mark. It also runs the task
 * once when started, so a server that was down catches up at once.
 *
 * One run at a time: a task that is still running when the next one is due makes that one skip. A task
 * that fails is reported to `onError` and does not stop the repetition. The timer does not keep the process
 * alive: the HTTP server does.
 * Not here: what the task does (usecases/), or the wiring (app.js). Tests never start it: index.js does.
 */
const OFFSET_MS = 1000;

export const makeRepeater = ({ task, intervalMs, onError }) => {
  let timer;
  let running = false;
  let stopped = true;

  const run = async () => {
    if (running) return;
    running = true;
    try {
      await task();
    } catch (error) {
      onError(error);
    } finally {
      running = false;
    }
  };

  const scheduleNext = () => {
    const delay = intervalMs - (Date.now() % intervalMs) + OFFSET_MS;
    timer = setTimeout(async () => {
      await run();
      if (!stopped) scheduleNext();
    }, delay);
    timer.unref();
  };

  return {
    start() {
      if (!stopped) return;
      stopped = false;
      void run();
      scheduleNext();
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
};
