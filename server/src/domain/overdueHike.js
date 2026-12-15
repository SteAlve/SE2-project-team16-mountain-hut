/**
 * The hikes that are not back (MH-24): how late a hike is, which alert it has reached and which email the
 * warden must get. The expected return time is the one of the hike; "late" is counted from it.
 *
 * Rules (story MH-24 and the product owner's answers #52 and #69):
 * - a hike that is not finished is overdue from 2 hours after its expected return;
 * - there is an alert at each whole hour late, from 2 to 6: +2, +3, +4, +5 and +6 hours; after the last one
 *   there are no more;
 * - the alert of a check is the one of the hours reached now, so a check that comes late (the server was
 *   down) raises only one (#52);
 * - when the hiker finishes a hike that had alerts, the staff and the warden are told (#69).
 *
 * Pure functions: the instants are Dates and `now` is handed in (the clock is not read here, and no Date is made
 * here: the moments that are worked out come out as milliseconds).
 */

export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;

// The first and the last alert, in whole hours past the expected return.
export const FIRST_ALERT_HOURS = 2;
export const LAST_ALERT_HOURS = 6;

export const ALERT_KIND = Object.freeze({
  OVERDUE: 'OVERDUE',
  RETURNED: 'RETURNED',
});

// What the list of the active hikes shows for each hike (mockup docs/mockups/overdue-hikes): on time, late
// (past the expected return for less than 2 hours) and overdue (2 hours or more).
export const HIKE_STATE = Object.freeze({
  ON_TIME: 'ON_TIME',
  LATE: 'LATE',
  OVERDUE: 'OVERDUE',
});

// A "hiker returned" alert is shown to the staff for this long after it was raised, so someone who logs in the
// next morning does not read yesterday's news. It is the length of the alerts: 6 hours (team decision).
export const RETURNED_ALERT_SHOWN_MS = LAST_ALERT_HOURS * HOUR_MS;

// The state of a hike at `now`, and how many minutes it is late (0 when on time; at least 1 as soon as it is
// late, so a hike never shows "0 min late").
export const lateness = (returnAt, now) => {
  const lateMs = now.getTime() - returnAt.getTime();
  if (lateMs <= 0) return { state: HIKE_STATE.ON_TIME, minutesLate: 0 };
  return {
    state: lateMs >= FIRST_ALERT_HOURS * HOUR_MS ? HIKE_STATE.OVERDUE : HIKE_STATE.LATE,
    minutesLate: Math.max(1, Math.floor(lateMs / MINUTE_MS)),
  };
};

// The alert a hike has reached at `now`: its whole hours late, from 2 to 6; null before the first alert.
export const alertHours = (returnAt, now) => {
  const hours = Math.floor((now.getTime() - returnAt.getTime()) / HOUR_MS);
  return hours < FIRST_ALERT_HOURS ? null : Math.min(LAST_ALERT_HOURS, hours);
};

// The latest expected return that is already overdue at `now`, in milliseconds: the hikes expected back at or
// before it. The use case turns it into an instant with the clock.
export const overdueSinceMs = (now) => now.getTime() - FIRST_ALERT_HOURS * HOUR_MS;

// The alert at 6 hours is the last one.
export const isLastAlert = (hoursLate) => hoursLate === LAST_ALERT_HOURS;

// The earliest moment, in milliseconds, of the "hiker returned" alerts the staff still sees at `now`.
export const returnedAlertsSinceMs = (now) => now.getTime() - RETURNED_ALERT_SHOWN_MS;

// Decides which emails to the warden are sent, from the alerts that have not been emailed yet. Each alert has
// `id`, `hikeId`, `kind`, `hoursLate` and `overdueEmailed` (true when an alert of that hike was already
// emailed). For each hike it answers `{ hikeId, ids, send }`: `send` is the alert to email, or null; `ids` are
// all its alerts not emailed yet, which are dealt with once the email is sent (or at once when `send` is null).
//
// - A hike with several overdue alerts not emailed (the email service was down) sends only the newest: the
//   warden gets one email with the delay of now, not a burst (the same spirit as #52).
// - A hike that was ended while its alerts were not emailed sends only "hiker returned", and only if the
//   warden had been told that the hiker was late: nobody is told that a hiker they never heard about is back.
// - A hike that is already finished (`finishedAt`) but has no "hiker returned" alert yet gets nothing now: the
//   overdue email would be out of date. Its alerts stay pending (`ids` empty) and the next check, which raises
//   the "hiker returned" alert, decides.
export const planAlertEmails = (alerts) => {
  const byHike = Map.groupBy(alerts, (alert) => alert.hikeId);
  return [...byHike].map(([hikeId, group]) => {
    const ids = group.map((alert) => alert.id);
    const returned = group.find((alert) => alert.kind === ALERT_KIND.RETURNED);
    if (returned) {
      return { hikeId, ids, send: group.some((alert) => alert.overdueEmailed) ? returned : null };
    }
    if (group.some((alert) => alert.finishedAt)) return { hikeId, ids: [], send: null };
    const newest = group.reduce((best, alert) => (alert.hoursLate > best.hoursLate ? alert : best), group[0]);
    return { hikeId, ids, send: newest };
  });
};
