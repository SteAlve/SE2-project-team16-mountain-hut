/**
 * Use case: a hiker registers a hike before leaving (MH-20): the start (null: the hut), the
 * destination, the route, the passage points in order, the departure and the expected return. The
 * times arrive as the local date and time
 * of the hut ('YYYY-MM-DDTHH:MM') and are saved as instants, so the later stories can compare them
 * with the clock.
 *
 * The party (MH-23) is optional: the party size (null: not specified) and the other members whose details
 * are known (maybe none). They are saved with the hike, all or nothing.
 *
 * Rules: all hikes start and return at the hut (product owner, #64). The departure is not in the past
 * because the story registers a hike before leaving (#172);
 * the times have no seconds, so a departure in the current minute is fine: the hiker leaves now. The
 * return is after the departure, and the times of the hike do not overlap another hike of the same
 * hiker (a hike that starts when another ends is fine). A known party size is not smaller than the
 * people identified: the hiker and the other members given (domain/hikeParty.js, #58).
 *
 * Returns the hike as the API shows it (with its status, MH-22: Planned, or In progress when the hiker leaves
 * now), with `registeredAt` (the local time of the hut) for the email.
 *
 * Errors: 403 the user is not a hiker; 400 the departure is in the past (code DEPARTURE_IN_PAST),
 * the return is not after the departure, the party size is smaller than the people identified or a party member is
 * the hiker (#296); 409 the times overlap another hike of the hiker (code HIKE_OVERLAP, with the hike in
 * the way as details).
 */
import { ConflictError, ForbiddenError, ValidationError } from '../domain/errors.js';
import { describeHike, describeMyHike, splitLocalDateTime } from '../domain/hike.js';
import { checkHikerNotMember, checkPartyFits } from '../domain/hikeParty.js';
import { ROLES } from '../domain/roles.js';

const MINUTE_MS = 60 * 1000;

export const makeRegisterHike = ({ hikes, clock, hutTimeZone }) => {
  const toInstant = (localDateTime) => {
    const { date, time } = splitLocalDateTime(localDateTime);
    return clock.at(date, time, hutTimeZone);
  };
  const toLocal = (instant) => clock.localDateTime(instant.getTime(), hutTimeZone);

  // Says which hike is in the way, so the hiker can choose other times.
  const overlapError = async ({ hikerId, departureAt, returnAt }) => {
    const other = await hikes.findOverlapping({ hikerId, departureAt, returnAt });
    if (other === null) return new ConflictError('The times overlap another hike', { code: 'HIKE_OVERLAP' });
    const { destination, departureAt: from, returnAt: to } = describeHike(other, toLocal);
    return new ConflictError(
      `The times overlap your hike to ${destination}, from ${from} to ${to}`,
      { code: 'HIKE_OVERLAP', details: { hike: { destination, departureAt: from, returnAt: to } } },
    );
  };

  return async ({
    user, start = null, destination, route, passagePoints, departureAt, returnAt, partySize = null, partyMembers = [],
  }) => {
    if (user.role !== ROLES.HIKER) throw new ForbiddenError('Only hikers can register a hike');
    if (start !== null) throw new ValidationError('start must be null (the hut)');

    const departure = toInstant(departureAt);
    const back = toInstant(returnAt);
    const thisMinute = Math.floor(clock.now().getTime() / MINUTE_MS) * MINUTE_MS;
    if (departure.getTime() < thisMinute) {
      throw new ValidationError('The departure cannot be in the past', { code: 'DEPARTURE_IN_PAST' });
    }
    if (back.getTime() <= departure.getTime()) {
      throw new ValidationError('The return must be after the departure');
    }
    checkPartyFits({ partySize, partyMembers });
    checkHikerNotMember({ partyMembers }, user);

    const saved = await hikes.insert({
      hikerId: user.id,
      start,
      destination,
      route,
      passagePoints,
      departureAt: departure,
      returnAt: back,
      partySize,
      partyMembers,
    });
    if (saved === null) throw await overlapError({ hikerId: user.id, departureAt: departure, returnAt: back });

    return { ...describeMyHike(saved, toLocal, clock.now()), registeredAt: toLocal(saved.createdAt) };
  };
};
