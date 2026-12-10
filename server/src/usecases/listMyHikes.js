/**
 * Use case: the hikes registered by the logged-in hiker (MH-20, the page "My hikes"), in order of
 * departure. All of them, the past ones too, each with its status (Planned, In progress, Completed or
 * Cancelled, MH-22) at the moment of the request and, for a finished hike, the moment it was finished. The
 * page splits them into its tabs. The times are the local date and time of the hut: 'YYYY-MM-DDTHH:MM'.
 *
 * Errors: 403 the user is not a hiker.
 */
import { ForbiddenError } from '../domain/errors.js';
import { describeMyHike } from '../domain/hike.js';
import { ROLES } from '../domain/roles.js';

export const makeListMyHikes = ({ hikes, clock, hutTimeZone }) => async ({ user }) => {
  if (user.role !== ROLES.HIKER) throw new ForbiddenError('Only hikers have hikes');

  const toLocal = (instant) => clock.localDateTime(instant.getTime(), hutTimeZone);
  const now = clock.now();
  const rows = await hikes.findByHiker(user.id);
  return rows.map((hike) => describeMyHike(hike, toLocal, now));
};
