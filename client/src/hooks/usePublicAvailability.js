// MH-04 seating preview; stale requests cannot replace the answer for the current choices.
// The request leaves after a short pause (#153): a party changed quickly from 1 to 7, or times clicked one after
// the other, ask for the seats once, with the last choices. Meanwhile the old answer is marked refreshing, so the
// booking cannot be reviewed before the current choices are checked.
import { useCallback, useEffect, useRef, useState } from 'react';
import { getSeating, getSlots } from '../api/slots.js';
import { availabilityResult } from '../lib/availabilityResult.js';

export const SEATING_PAUSE_MS = 300;

export function usePublicAvailability(slot, partySize, onSlotsRefreshed) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const previousQuery = useRef(null);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const slotId = slot?.slotId;
  const freeSeats = slot?.freeSeats;
  const bookable = slot?.bookable;
  const label = slot?.label;
  const key = `${slotId}:${partySize}:${attempt}`;
  const revision = `${freeSeats}:${bookable}`;
  useEffect(() => {
    if (!slotId) return;
    let active = true;
    const timer = setTimeout(() => {
      // Polling already fetches the slot list: only a refused new selection/retry reloads it. Counted when the
      // request leaves, not when a choice made during the pause is replaced by the next one.
      const refreshSlots = previousQuery.current !== key;
      previousQuery.current = key;
      return getSeating(slotId, partySize).then(
        ({ tables }) => {
          if (active) setResult({ key, revision, partySize, status: 'available', tables });
        },
        async (error) => {
          if (!active) return;
          const unavailable = [404, 409, 422].includes(error.status);
          const latestSlots = unavailable && refreshSlots ? await getSlots().catch(() => null) : null;
          const latest = latestSlots?.find((s) => s.slotId === slotId);
          if (active) {
            if (latestSlots) onSlotsRefreshed(latestSlots);
            setResult({ key, revision, partySize, status: unavailable ? 'unavailable' : 'error', error, latest });
          }
        },
      );
    }, SEATING_PAUSE_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [slotId, partySize, revision, key, onSlotsRefreshed]);
  if (!slotId) return null;
  return availabilityResult(result, key, revision, {
    freeSeats: result?.key === key && result.revision === revision ? result.latest?.freeSeats ?? freeSeats : freeSeats,
    label,
    retry,
  });
}
