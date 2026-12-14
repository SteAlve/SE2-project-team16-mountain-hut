/**
 * DAO of the hikes of the hikers (table hike, MH-20 and MH-22) and of their party (MH-23: the column
 * party_size and the table hike_party_member). It only reads and writes rows: the rules of the hut are in the
 * use cases, and the one the database decides (two hikes of a hiker cannot overlap in time) is the constraint
 * hike_no_overlap. The departure, the return and the moment a hike was finished (null while it is not) are
 * instants (Date). A null start means the hut; a null party size means it was not specified.
 */
import { all, get, inTransaction, run } from './db.js';

// The other members of the party of the hike, in the order the hiker gave them: an array (maybe empty) of
// { firstName, lastName, phone }, phone null when it was not given.
const PARTY_MEMBERS = `
  COALESCE(
    (
      SELECT json_agg(
        json_build_object('firstName', member.first_name, 'lastName', member.last_name, 'phone', member.phone)
        ORDER BY member.position
      )
      FROM hike_party_member AS member
      WHERE member.hike_id = hike.id
    ),
    '[]'::json
  )
`;

const COLUMNS = `
  id,
  start_point AS "start",
  destination,
  route,
  passage_points AS "passagePoints",
  departure_at AS "departureAt",
  return_at AS "returnAt",
  finished_at AS "finishedAt",
  created_at AS "createdAt",
  party_size AS "partySize",
  ${PARTY_MEMBERS} AS "partyMembers"
`;

// Saves the other members of the party of a hike, in order (MH-23). Inside the transaction of the caller.
const insertPartyMembers = async (hikeId, partyMembers) => {
  if (partyMembers.length === 0) return;
  await run(
    `
      INSERT INTO hike_party_member (hike_id, position, first_name, last_name, phone)
      SELECT $1, member.position, member.first_name, member.last_name, member.phone
      FROM unnest($2::TEXT[], $3::TEXT[], $4::TEXT[]) WITH ORDINALITY
        AS member (first_name, last_name, phone, position)
    `,
    [
      hikeId,
      partyMembers.map(({ firstName }) => firstName),
      partyMembers.map(({ lastName }) => lastName),
      partyMembers.map(({ phone }) => phone ?? null),
    ],
  );
};

// The time a hike takes, as a range: the same as in the constraint hike_no_overlap. From its departure to
// its expected return, or to the moment it was finished when that came first. A hike finished before its
// departure (a cancelled one) takes none: the range is empty.
const TAKEN = `tstzrange(
  departure_at,
  GREATEST(departure_at, LEAST(return_at, COALESCE(finished_at, return_at))),
  '[)'
)`;

// Saves a hike with its party (MH-23: the party size, null when not specified, and the other members whose
// details are known, maybe none), all or nothing. Returns the saved row, or null when its times overlap another
// hike of the same hiker (the constraint hike_no_overlap decides, so two requests at the same time cannot both
// succeed). A hike that starts when another ends does not overlap it. Any other error is thrown.
// The savepoint of inTransaction keeps a transaction around it usable after a refused hike.
export const insert = async ({
  hikerId, start, destination, route, passagePoints, departureAt, returnAt, partySize = null, partyMembers = [],
}) => {
  try {
    return await inTransaction(async () => {
      const saved = await get(
        `
          INSERT INTO hike (
            hiker_id, start_point, destination, route, passage_points, departure_at, return_at, party_size
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          RETURNING id
        `,
        [hikerId, start, destination, route, passagePoints, departureAt, returnAt, partySize],
      );
      await insertPartyMembers(saved.id, partyMembers);
      return get(`SELECT ${COLUMNS} FROM hike WHERE id = $1`, [saved.id]);
    });
  } catch (error) {
    if (error.constraint === 'hike_no_overlap') return null;
    throw error;
  }
};

// The hike of the hiker whose time overlaps the given one (the first by departure), or null. It uses the
// time a hike takes, as the constraint does: a hike finished does not stand in the way of the time it
// no longer takes. It names the hike in the way when insert() refused one.
export const findOverlapping = ({ hikerId, departureAt, returnAt }) => get(
  `
    SELECT ${COLUMNS}
    FROM hike
    WHERE hiker_id = $1 AND ${TAKEN} && tstzrange($2::TIMESTAMPTZ, $3::TIMESTAMPTZ, '[)')
    ORDER BY departure_at, id
    LIMIT 1
  `,
  [hikerId, departureAt, returnAt],
);

// One hike of a hiker, whatever its status, or null when there is none: it does not exist or it is
// someone else's. The id is compared as a BIGINT: an id too big for INTEGER is a hike that does not
// exist, not an "out of range" error.
export const findOfHiker = ({ hikeId, hikerId }) => get(
  `
    SELECT ${COLUMNS}
    FROM hike
    WHERE id = $1::BIGINT AND hiker_id = $2
  `,
  [hikeId, hikerId],
);

// Finishes a hike of the hiker (MH-22): saves the minute it was finished (the use case rounds it down), once. The condition is in the
// UPDATE, so two requests at the same time cannot both win. Returns the hike, or null when there is none to
// finish: it does not exist, it is someone else's or it was finished already (findOfHiker tells which).
export const finish = ({ hikeId, hikerId, finishedAt }) => get(
  `
    UPDATE hike
    SET finished_at = $3
    WHERE id = $1::BIGINT AND hiker_id = $2 AND finished_at IS NULL
    RETURNING ${COLUMNS}
  `,
  [hikeId, hikerId, finishedAt],
);

// Replaces the party of a hike of the hiker (MH-23): the party size and the other members, all of them, in one
// transaction. Only while the hike can still be changed: it is not finished and its departure is after `now`
// (product owner, #71: until the hike starts; a hike starts at its departure, the instant included, #53).
// Lock the owner's row first, then sample the supplied clock callback. A Date is also accepted for callers
// operating at a fixed instant. The condition is in the UPDATE, so a hike finished
// (MH-22) at the same time cannot get a new party, and two updates at the same time are saved one after the
// other, never mixed. Returns the hike with its new party, or null when nothing was changed: the hike does not
// exist, it is someone else's, it is finished or it has started (findOfHiker tells which). Nothing is saved then.
export const updateParty = ({ hikeId, hikerId, partySize, partyMembers, now }) => inTransaction(async () => {
  const locked = await get(
    'SELECT id FROM hike WHERE id = $1::BIGINT AND hiker_id = $2 FOR UPDATE',
    [hikeId, hikerId],
  );
  if (locked === null) return null;
  const checkedAt = typeof now === 'function' ? now() : now;
  const updated = await get(
    `
      UPDATE hike
      SET party_size = $3
      WHERE id = $1::BIGINT AND hiker_id = $2 AND finished_at IS NULL AND departure_at > $4
      RETURNING id
    `,
    [hikeId, hikerId, partySize, checkedAt],
  );
  if (updated === null) return null;
  await run('DELETE FROM hike_party_member WHERE hike_id = $1', [updated.id]);
  await insertPartyMembers(updated.id, partyMembers);
  return get(`SELECT ${COLUMNS} FROM hike WHERE id = $1`, [updated.id]);
});

// All the hikes of a hiker, in order of departure.
export const findByHiker = (hikerId) => all(
  `
    SELECT ${COLUMNS}
    FROM hike
    WHERE hiker_id = $1
    ORDER BY departure_at, id
  `,
  [hikerId],
);

// The active hikes of all hikers (MH-21): the ones whose departure is not after `now` and that are not
// finished, with the name and the phone of the hiker (the contact of the party, MH-23) and the party, the
// soonest expected return first. A hike is started at its planned departure time (product owner, PO issue 53
// of the requirements repository), the departure instant included. It stays active also past its expected
// return, until its hiker finishes it (MH-22).
export const findActive = (now) => all(
  `
    SELECT
      hike.id,
      hike.start_point AS "start",
      hike.destination,
      hike.route,
      hike.passage_points AS "passagePoints",
      hike.departure_at AS "departureAt",
      hike.return_at AS "returnAt",
      hike.party_size AS "partySize",
      ${PARTY_MEMBERS} AS "partyMembers",
      hiker.id AS "hikerId",
      hiker.first_name AS "firstName",
      hiker.last_name AS "lastName",
      hiker.phone AS "phone"
    FROM hike
    JOIN app_user AS hiker ON hiker.id = hike.hiker_id
    WHERE hike.departure_at <= $1 AND hike.finished_at IS NULL
    ORDER BY hike.return_at, hike.id
  `,
  [now],
);

// The hikes that have started, are not finished and are expected back at or before `expectedBackBy` (MH-24):
// the candidates for an overdue alert. The use case decides which alert each one has reached. A hike that
// already has the last alert (6 hours) is not a candidate any more, so the hikes that are never ended are not
// checked again every minute for ever; a hike that missed it (server down) still gets it, as in #52.
export const findStartedUnfinished = ({ now, expectedBackBy }) => all(
  `
    SELECT ${COLUMNS}
    FROM hike
    WHERE departure_at <= $1 AND finished_at IS NULL AND return_at <= $2
      AND NOT EXISTS (
        SELECT 1 FROM hike_alert
        WHERE hike_alert.hike_id = hike.id AND hike_alert.kind = 'OVERDUE' AND hike_alert.hours_late = 6
      )
    ORDER BY return_at, id
  `,
  [now, expectedBackBy],
);
