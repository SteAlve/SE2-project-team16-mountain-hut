/**
 * DAO of the alerts about the hikes that are not back (table hike_alert, MH-24). It only reads and writes
 * rows: which alert a hike has reached, and which email is sent, are decided in domain/overdueHike.js and
 * in the use cases. The unique index hike_alert_once_idx keeps the same alert from being raised twice,
 * even by two checks at the same time.
 */
import { all, get, run } from './db.js';

// Raises the overdue alert of `hoursLate` hours for a hike. Returns true when it is new, false when the
// hike already had it or is finished (a hiker who ends the hike while a check runs gets no alert).
export const insertOverdue = async ({ hikeId, hoursLate, createdAt }) => (await get(
  `
    INSERT INTO hike_alert (hike_id, kind, hours_late, created_at)
    SELECT hike.id, 'OVERDUE', $2, $3
    FROM hike
    WHERE hike.id = $1 AND hike.finished_at IS NULL
    ON CONFLICT DO NOTHING
    RETURNING id
  `,
  [hikeId, hoursLate, createdAt],
)) !== null;

// Raises the "hiker returned" alert of a hike. Returns true when it is new.
export const insertReturned = async ({ hikeId, createdAt }) => (await get(
  `
    INSERT INTO hike_alert (hike_id, kind, created_at)
    VALUES ($1, 'RETURNED', $2)
    ON CONFLICT DO NOTHING
    RETURNING id
  `,
  [hikeId, createdAt],
)) !== null;

// The hikes that were finished after having an overdue alert and have no "hiker returned" alert yet.
export const findFinishedWithoutReturnedAlert = () => all(
  `
    SELECT hike.id
    FROM hike
    WHERE hike.finished_at IS NOT NULL
      AND EXISTS (SELECT 1 FROM hike_alert WHERE hike_id = hike.id AND kind = 'OVERDUE')
      AND NOT EXISTS (SELECT 1 FROM hike_alert WHERE hike_id = hike.id AND kind = 'RETURNED')
    ORDER BY hike.id
  `,
);

// The alerts whose email to the warden is still to be dealt with, oldest first, each with its hike and the
// hiker. `overdueEmailed` says whether an overdue alert of the same hike was emailed before.
export const findToEmail = () => all(
  `
    SELECT
      alert.id,
      alert.hike_id AS "hikeId",
      alert.kind,
      alert.hours_late AS "hoursLate",
      EXISTS (
        SELECT 1 FROM hike_alert AS sent
        WHERE sent.hike_id = alert.hike_id AND sent.kind = 'OVERDUE' AND sent.emailed_at IS NOT NULL
      ) AS "overdueEmailed",
      hike.start_point AS "start",
      hike.destination,
      hike.route,
      hike.passage_points AS "passagePoints",
      hike.departure_at AS "departureAt",
      hike.return_at AS "returnAt",
      hike.finished_at AS "finishedAt",
      hiker.first_name AS "firstName",
      hiker.last_name AS "lastName"
    FROM hike_alert AS alert
    JOIN hike ON hike.id = alert.hike_id
    JOIN app_user AS hiker ON hiker.id = hike.hiker_id
    WHERE alert.emailed_at IS NULL
    ORDER BY alert.hike_id, alert.id
  `,
);

// Marks the emails of these alerts as dealt with (sent, or not needed any more) at `emailedAt`.
export const markEmailed = ({ ids, emailedAt }) => run(
  'UPDATE hike_alert SET emailed_at = $2 WHERE id = ANY($1::INTEGER[]) AND emailed_at IS NULL',
  [ids, emailedAt],
);

// For the pop-up (MH-24): the hikes still open that have alerts, each with its latest alert only, the longest
// delay first. A finished hike is not here: its alerts are over.
export const findOpenOverdue = () => all(
  `
    SELECT *
    FROM (
      SELECT DISTINCT ON (alert.hike_id)
        alert.id AS "alertId",
        alert.hours_late AS "hoursLate",
        hike.id AS "hikeId",
        hike.destination,
        hike.return_at AS "returnAt",
        hiker.id AS "hikerId",
        hiker.first_name AS "firstName",
        hiker.last_name AS "lastName"
      FROM hike_alert AS alert
      JOIN hike ON hike.id = alert.hike_id
      JOIN app_user AS hiker ON hiker.id = hike.hiker_id
      WHERE alert.kind = 'OVERDUE' AND hike.finished_at IS NULL
      ORDER BY alert.hike_id, alert.hours_late DESC
    ) AS latest
    ORDER BY "hoursLate" DESC, "returnAt", "hikeId"
  `,
);

// For the pop-up (MH-24): the "hiker returned" alerts raised at or after `since`, the newest first.
export const findReturnedSince = (since) => all(
  `
    SELECT
      alert.id AS "alertId",
      hike.id AS "hikeId",
      hike.destination,
      hike.return_at AS "returnAt",
      hike.finished_at AS "finishedAt",
      hiker.id AS "hikerId",
      hiker.first_name AS "firstName",
      hiker.last_name AS "lastName"
    FROM hike_alert AS alert
    JOIN hike ON hike.id = alert.hike_id
    JOIN app_user AS hiker ON hiker.id = hike.hiker_id
    WHERE alert.kind = 'RETURNED' AND alert.created_at >= $1
    ORDER BY alert.created_at DESC, alert.id DESC
  `,
  [since],
);
