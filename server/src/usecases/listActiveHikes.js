/**
 * Use case: the hikes in progress of all hikers, for the staff (MH-21, the page "Active hikes"),
 * the soonest expected return first, each with the name of its hiker. A hike is active from its planned
 * departure time (dao/hikes.js, findActive); it stays on the list past its expected return, until its hiker
 * finishes it (MH-22): a finished hike, completed or cancelled, is not on the list. Each hike has its state at the
 * moment of the request (on time, late, overdue) and the minutes it is late (MH-24). The times are the local date and
 * time of the hut: 'YYYY-MM-DDTHH:MM'.
 *
 * Errors: 403 the user is not staff.
 */
import { describeActiveHike } from '../domain/hike.js';
import { requireStaff } from './requireStaff.js';

export const makeListActiveHikes = ({ hikes, clock, hutTimeZone }) => async ({ user }) => {
  requireStaff(user);

  const toLocal = (instant) => clock.localDateTime(instant.getTime(), hutTimeZone);
  const now = clock.now();
  const rows = await hikes.findActive(now);
  return rows.map((hike) => describeActiveHike(hike, toLocal, now));
};
