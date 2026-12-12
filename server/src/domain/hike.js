/**
 * The hikes that a hiker registers (MH-20) and finishes (MH-22). A hike has a start, a destination, a
 * route (a text), the passage points in order and a departure and an expected return. The start is
 * optional: null means the hut, where a hike usually starts. A hike finished by its hiker has the moment
 * it was finished. A hike also has its party (MH-23, domain/hikeParty.js): the party size, null when it was
 * not specified, and the other members whose details are known, maybe none.
 *
 * Pure functions. The times of the database are instants, while the API speaks in the local time of
 * the hut: 'YYYY-MM-DDTHH:MM'. The use cases turn the one into the other with the clock, and hand the
 * conversion in as `toLocal`.
 */

import { lateness } from './overdueHike.js';

// A hike as the API shows it, from a row of the database. `toLocal` writes an instant (Date) as the
// local date and time of the hut.
export const describeHike = (hike, toLocal) => ({
  id: hike.id,
  start: hike.start,
  destination: hike.destination,
  route: hike.route,
  passagePoints: hike.passagePoints,
  departureAt: toLocal(hike.departureAt),
  returnAt: toLocal(hike.returnAt),
  partySize: hike.partySize ?? null,
  partyMembers: (hike.partyMembers ?? []).map(({ firstName, lastName, phone }) => ({
    firstName, lastName, phone: phone ?? null,
  })),
});

export const HIKE_STATUS = {
  PLANNED: 'PLANNED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
};

// The status of a hike at `now`, worked out from its times and from the moment it was finished (mockup
// docs/mockups/confirm-safe-arrival). A hike is started at its planned departure time, the instant included
// (product owner, #53). Finished: Cancelled when that was before the departure, Completed when it was at
// or after it. Not finished: Planned before the departure, In progress from it on, also past its expected
// return (the alerts of the late hikes are MH-24 and MH-26). `departureAt`, `finishedAt` and `now` are
// instants (Date); `finishedAt` is null while the hike is not finished.
export const hikeStatus = ({ departureAt, finishedAt = null }, now) => {
  if (finishedAt !== null) {
    return finishedAt.getTime() < departureAt.getTime() ? HIKE_STATUS.CANCELLED : HIKE_STATUS.COMPLETED;
  }
  return now.getTime() < departureAt.getTime() ? HIKE_STATUS.PLANNED : HIKE_STATUS.IN_PROGRESS;
};

// A hike of the hiker as the page "My hikes" shows it: the hike, the moment it was finished (the local time
// of the hut, null while it is not) and its status at `now`.
export const describeMyHike = (hike, toLocal, now) => ({
  ...describeHike(hike, toLocal),
  finishedAt: hike.finishedAt ? toLocal(hike.finishedAt) : null,
  status: hikeStatus(hike, now),
});

// 'YYYY-MM-DDTHH:MM' -> { date: 'YYYY-MM-DD', time: 'HH:MM' }, for the clock that turns it into an instant.
export const splitLocalDateTime = (localDateTime) => {
  const [date, time] = localDateTime.split('T');
  return { date, time };
};

// A hike of the list of the active hikes (MH-21): the hike, the hiker who registered it (with the phone, as the
// contact of the party, MH-23; null when the hiker has none) and, at `now`, its state (on time, late, overdue) and
// the minutes it is late (MH-24). `now` is an instant (Date).
export const describeActiveHike = (hike, toLocal, now) => ({
  ...describeHike(hike, toLocal),
  hiker: { id: hike.hikerId, firstName: hike.firstName, lastName: hike.lastName, phone: hike.phone ?? null },
  ...lateness(hike.returnAt, now),
});
