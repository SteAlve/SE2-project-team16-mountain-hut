/**
 * The hikes that a hiker registers (MH-20). A hike has a start, a destination, a route (a text), the
 * passage points in order and a departure and an expected return. The start is optional: null means
 * the hut, where a hike usually starts.
 *
 * Pure functions. The times of the database are instants, while the API speaks in the local time of
 * the hut: 'YYYY-MM-DDTHH:MM'. The use cases turn the one into the other with the clock, and hand the
 * conversion in as `toLocal`.
 */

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
});

// 'YYYY-MM-DDTHH:MM' -> { date: 'YYYY-MM-DD', time: 'HH:MM' }, for the clock that turns it into an instant.
export const splitLocalDateTime = (localDateTime) => {
  const [date, time] = localDateTime.split('T');
  return { date, time };
};

// A hike of the list of the active hikes (MH-21): the hike, and the hiker who registered it.
export const describeActiveHike = (hike, toLocal) => ({
  ...describeHike(hike, toLocal),
  hiker: { id: hike.hikerId, firstName: hike.firstName, lastName: hike.lastName },
});
