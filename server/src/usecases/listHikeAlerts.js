/**
 * Use case: the alerts of the hikes that are not back, for the pop-up of the staff (MH-24). The browser
 * asks at login and every 5 minutes on the clock; the server does not know who has seen what, so it
 * answers with what is true now and the browser keeps the ids it has already shown.
 *
 * - overdue: for each hike that is not finished and has alerts, its latest alert (2 to 6 hours late; at 6 it
 *   is the last, also when the hike is later still), the longest delay first. A finished hike is not here.
 * - returned: the hikes that were finished after having alerts (product owner, #69), raised in the last 6
 *   hours, the newest first.
 *
 * The times are the local date and time of the hut: 'YYYY-MM-DDTHH:MM'.
 *
 * Errors: 403 the user is not staff.
 */
import { isLastAlert, returnedAlertsSinceMs } from '../domain/overdueHike.js';
import { requireStaff } from './requireStaff.js';

export const makeListHikeAlerts = ({ hikeAlerts, clock, hutTimeZone }) => async ({ user }) => {
  requireStaff(user);

  const toLocal = (instant) => clock.localDateTime(instant.getTime(), hutTimeZone);
  const hiker = (row) => ({ id: row.hikerId, firstName: row.firstName, lastName: row.lastName });

  const overdue = await hikeAlerts.findOpenOverdue();
  const returned = await hikeAlerts.findReturnedSince(clock.instant(returnedAlertsSinceMs(clock.now())));

  return {
    overdue: overdue.map((row) => ({
      alertId: row.alertId,
      hikeId: row.hikeId,
      hiker: hiker(row),
      destination: row.destination,
      returnAt: toLocal(row.returnAt),
      hoursLate: row.hoursLate,
      isLast: isLastAlert(row.hoursLate),
    })),
    returned: returned.map((row) => ({
      alertId: row.alertId,
      hikeId: row.hikeId,
      hiker: hiker(row),
      destination: row.destination,
      returnAt: toLocal(row.returnAt),
      finishedAt: toLocal(row.finishedAt),
    })),
  };
};
