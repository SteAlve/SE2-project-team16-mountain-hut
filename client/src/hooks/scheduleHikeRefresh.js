import { REFRESH_MS } from '../lib/activeHikes.js';

// The server checks at second 1. Read its results at :00:05, :05:05, etc.
const OFFSET_MS = 5_000;

export function scheduleHikeRefresh(load) {
  let timer;
  function scheduleNext() {
    const delay = REFRESH_MS - ((Date.now() - OFFSET_MS) % REFRESH_MS);
    timer = setTimeout(() => {
      void load();
      scheduleNext();
    }, delay);
  }
  function onVisibilityChange() {
    if (document.visibilityState === 'visible') void load();
  }

  void load();
  scheduleNext();
  document.addEventListener('visibilitychange', onVisibilityChange);
  return () => {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
