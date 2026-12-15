/**
 * Use case: a hiker updates the party of one of their hikes (MH-23, mockup docs/mockups/party-members, "Edit" on a
 * planned hike): the party size (null: not specified) and the other members whose details are known. The new
 * party replaces the saved one as a whole; the route and the times do not change here (they are MH-27).
 *
 * Rules (product owner, #71): the party can be updated until the hike starts, so only while it is planned: not
 * finished (completed or cancelled, MH-22) and before its planned departure, by the clock of the server (a hike
 * starts at its departure, the instant included, #53). The DAO locks the hike before sampling the clock and checking the deadline
 * (dao/hikes.js, updateParty), so a hike that starts, or is finished, while the hiker is editing cannot get the new
 * party: nothing is saved and the saved party stays as it was. A known party size is not smaller than the people
 * identified (domain/hikeParty.js, #58). Nothing is emailed (team decision: the email of MH-20 is a snapshot of
 * the registration).
 *
 * Returns the hike as the page "My hikes" shows it, with its new party and its status.
 *
 * Errors: 403 the user is not a hiker; 400 the party size is smaller than the people identified or a party member is
 * the hiker (#296); 404 the hike does not exist or is another hiker's; 409 the hike is finished (code HIKE_ALREADY_FINISHED) or 422 it has
 * started (code HIKE_STARTED), both with the hike as it is saved, its party included, in `details.hike`, so the
 * page can show the saved party read-only.
 */
import { ConflictError, ForbiddenError, NotFoundError, UnprocessableError } from '../domain/errors.js';
import { describeMyHike, HIKE_STATUS } from '../domain/hike.js';
import { checkHikerNotMember, checkPartyFits } from '../domain/hikeParty.js';
import { ROLES } from '../domain/roles.js';

export const makeUpdateHikeParty = ({ hikes, clock, hutTimeZone }) => async ({
  user, hikeId, partySize, partyMembers,
}) => {
  if (user.role !== ROLES.HIKER) throw new ForbiddenError('Only hikers can update the party of a hike');
  checkPartyFits({ partySize, partyMembers });
  checkHikerNotMember({ partyMembers }, user);

  const toLocal = (instant) => clock.localDateTime(instant.getTime(), hutTimeZone);
  // Sample the clock after the DAO has acquired the row lock, including any wait.
  const updated = await hikes.updateParty({ hikeId, hikerId: user.id, partySize, partyMembers, now: () => clock.now() });
  if (updated !== null) return describeMyHike(updated, toLocal, clock.now());

  // Nothing was saved: the hike is not there, it is finished or it has started.
  const existing = await hikes.findOfHiker({ hikeId, hikerId: user.id });
  if (existing === null) throw new NotFoundError(`Hike ${hikeId} not found`);

  const hike = describeMyHike(existing, toLocal, clock.now());
  if (hike.status === HIKE_STATUS.COMPLETED || hike.status === HIKE_STATUS.CANCELLED) {
    const what = hike.status === HIKE_STATUS.CANCELLED ? 'cancelled' : 'completed';
    throw new ConflictError(
      `Your hike to ${hike.destination} is already ${what} (${hike.finishedAt}): its party can no longer be updated`,
      { code: 'HIKE_ALREADY_FINISHED', details: { hike } },
    );
  }
  throw new UnprocessableError(
    `Your hike to ${hike.destination} has already started (${hike.departureAt}): its party can no longer be updated`,
    { code: 'HIKE_STARTED', details: { hike } },
  );
};
