/**
 * Use case: a hiker finishes one of their hikes (MH-22, mockup docs/mockups/confirm-safe-arrival): "I'm back
 * safely", "I didn't leave" and "Cancel hike" all do this. The server saves the moment it received the
 * request and the status follows from it, not from the button pressed: a hike finished before its planned
 * departure is Cancelled, one finished at or after it is Completed (product owner, #53: a hike starts at its
 * planned departure time, and a hiker who does not leave can declare it finished, even before it starts).
 * A hike finished after its departure is Completed also when the hiker never left. Finishing cannot be
 * undone, and nothing is emailed.
 *
 * Returns the hike as the page "My hikes" shows it, with its status and the moment it was finished (the local
 * time of the hut: 'YYYY-MM-DDTHH:MM').
 *
 * Errors: 403 the user is not a hiker (finishing a hike for a hiker is the staff's story, MH-30); 404 the
 * hike does not exist or is another hiker's; 409 the hike was already finished (code HIKE_ALREADY_FINISHED,
 * with the hike, its status and the moment it was finished as details).
 */
import { ConflictError, ForbiddenError, NotFoundError } from '../domain/errors.js';
import { describeMyHike, HIKE_STATUS } from '../domain/hike.js';
import { ROLES } from '../domain/roles.js';

export const makeFinishHike = ({ hikes, clock, hutTimeZone }) => async ({ user, hikeId }) => {
  if (user.role !== ROLES.HIKER) throw new ForbiddenError('Only hikers can finish a hike');

  const toLocal = (instant) => clock.localDateTime(instant.getTime(), hutTimeZone);
  const now = clock.now();

  // One UPDATE decides, so two requests at the same time cannot both finish the hike.
  const finished = await hikes.finish({ hikeId, hikerId: user.id, finishedAt: now });
  if (finished !== null) return describeMyHike(finished, toLocal, now);

  // Nothing was finished: the hike is not there, or it was finished before.
  const existing = await hikes.findOfHiker({ hikeId, hikerId: user.id });
  if (existing === null) throw new NotFoundError(`Hike ${hikeId} not found`);

  const { destination, departureAt, returnAt, status, finishedAt } = describeMyHike(existing, toLocal, now);
  const what = status === HIKE_STATUS.CANCELLED ? 'cancelled' : 'completed';
  throw new ConflictError(`Your hike to ${destination} is already ${what} (${finishedAt})`, {
    code: 'HIKE_ALREADY_FINISHED',
    details: { hike: { destination, departureAt, returnAt, status, finishedAt } },
  });
};
