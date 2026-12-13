/** Timers for the staff list refresh and the next planned departure in My hikes. */
import { REFRESH_MS } from '../lib/activeHikes.js';
import { hutInstant } from '../lib/changeBooking.js';

// The server checks at second 1. Read its results at :00:05, :05:05, etc.
const OFFSET_MS = 5_000;
const MAX_TIMEOUT_MS = 2_147_483_647;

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

// Recheck the deadline when a timeout fires, since a long wait may need several timeouts.
export function scheduleHikeDeparture(departureAt, onDeparture) {
  const deadline = hutInstant(departureAt.slice(0, 10), departureAt.slice(11)).getTime();
  let timer;

  function scheduleNext() {
    const delay = Math.min(Math.max(0, deadline - Date.now()), MAX_TIMEOUT_MS);
    timer = setTimeout(() => {
      if (Date.now() >= deadline) onDeparture();
      else scheduleNext();
    }, delay);
  }

  scheduleNext();
  return () => clearTimeout(timer);
}
