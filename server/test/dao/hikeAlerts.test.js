import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { all, close, get, run } from '../../src/dao/db.js';
import * as hikeAlerts from '../../src/dao/hikeAlerts.js';
import * as hikes from '../../src/dao/hikes.js';
import * as users from '../../src/dao/users.js';

// MH-24 Identify overdue hikers, on the test database: the table hike_alert (migration 009) and its rules,
// dao/hikeAlerts.js, the candidates of the check (hikes.findStartedUnfinished) and the wardens to email
// (users.findWardens). The times are in 2090 and the users are "mh24-dao-", so other tests and the seed never
// get in the way: the queries that read every hike are filtered on the hikes made here.
const EMAIL_PATTERN = 'mh24-dao-%@example.com';
const CHECK_VIOLATION = '23514';
const UNIQUE_VIOLATION = '23505';

const at = (iso) => new Date(iso);

const clean = async () => {
  // the alerts go with their hike (ON DELETE CASCADE)
  await run('DELETE FROM hike WHERE hiker_id IN (SELECT id FROM app_user WHERE email LIKE $1)', [EMAIL_PATTERN]);
  await run('DELETE FROM app_user WHERE email LIKE $1', [EMAIL_PATTERN]);
};

const newUser = async (firstName, role = 'HIKER', lastName = 'Rossi') => (await get(
  `INSERT INTO app_user (first_name, last_name, email, role, password_hash)
   VALUES ($1, $2, $3, $4, 'x') RETURNING id`,
  [firstName, lastName, `mh24-dao-${firstName.toLowerCase()}@example.com`, role],
)).id;

const newHike = async (hikerId, {
  destination = 'Passo Alpe Lunga', start = null, passagePoints = [], departureAt, returnAt,
}) => (await get(
  `INSERT INTO hike (hiker_id, start_point, destination, route, passage_points, departure_at, return_at)
   VALUES ($1, $2, $3, 'Ridge path', $4, $5, $6) RETURNING id`,
  [hikerId, start, destination, passagePoints, at(departureAt), at(returnAt)],
)).id;

// A hike of its own hiker, so that the times of the hikes of a test never overlap.
const hikeOf = async (firstName, times) => newHike(await newUser(firstName), times);

const finish = (hikeId, finishedAt) => run('UPDATE hike SET finished_at = $2 WHERE id = $1', [hikeId, at(finishedAt)]);

// A row written as it is, to try the rules of the table.
const insertRow = (hikeId, kind, hoursLate) => run(
  'INSERT INTO hike_alert (hike_id, kind, hours_late) VALUES ($1, $2, $3)',
  [hikeId, kind, hoursLate],
);

const alertsOf = (hikeId) => all(
  `SELECT id, kind, hours_late AS "hoursLate", created_at AS "createdAt", emailed_at AS "emailedAt"
   FROM hike_alert WHERE hike_id = $1 ORDER BY id`,
  [hikeId],
);

const ours = (rows, ids, key = 'hikeId') => rows.filter((row) => ids.includes(row[key]));

// Departure 07:30 and expected return 17:00 (Rome, summer time), on 18 July 2090: overdue from 19:00.
const DAY = { departureAt: '2090-07-18T05:30:00Z', returnAt: '2090-07-18T15:00:00Z' };

beforeEach(clean);
afterAll(async () => {
  await clean();
  await close();
});

describe('migration 009, the table hike_alert', () => {
  it('refuses an overdue alert without its hours late, or outside 2 to 6 hours', async () => {
    const hike = await hikeOf('Mara', DAY);

    for (const hoursLate of [null, 0, 1, 7]) {
      await expect(insertRow(hike, 'OVERDUE', hoursLate)).rejects.toMatchObject({ code: CHECK_VIOLATION });
    }
    expect(await alertsOf(hike)).toEqual([]);
  });

  it('accepts an overdue alert from 2 to 6 hours late', async () => {
    const hike = await hikeOf('Mara', DAY);

    for (const hoursLate of [2, 3, 4, 5, 6]) await insertRow(hike, 'OVERDUE', hoursLate);
    expect((await alertsOf(hike)).map(({ hoursLate }) => hoursLate)).toEqual([2, 3, 4, 5, 6]);
  });

  it('refuses a "hiker returned" alert with hours late, and any other kind', async () => {
    const hike = await hikeOf('Mara', DAY);

    await expect(insertRow(hike, 'RETURNED', 3)).rejects.toMatchObject({ code: CHECK_VIOLATION });
    await expect(insertRow(hike, 'LATE', null)).rejects.toMatchObject({ code: CHECK_VIOLATION });
    await expect(insertRow(hike, 'LATE', 3)).rejects.toMatchObject({ code: CHECK_VIOLATION });
    expect(await alertsOf(hike)).toEqual([]);
  });

  it('keeps one alert of each kind and level per hike', async () => {
    const hike = await hikeOf('Mara', DAY);
    const other = await hikeOf('Luca', DAY);
    await insertRow(hike, 'OVERDUE', 2);
    await insertRow(hike, 'RETURNED', null);

    await expect(insertRow(hike, 'OVERDUE', 2)).rejects.toMatchObject({ code: UNIQUE_VIOLATION });
    await expect(insertRow(hike, 'RETURNED', null)).rejects.toMatchObject({ code: UNIQUE_VIOLATION });
    await insertRow(hike, 'OVERDUE', 3);
    await insertRow(other, 'OVERDUE', 2);

    expect((await alertsOf(hike)).map(({ kind, hoursLate }) => [kind, hoursLate]))
      .toEqual([['OVERDUE', 2], ['RETURNED', null], ['OVERDUE', 3]]);
  });

  it('deletes the alerts of a hike with the hike', async () => {
    const hike = await hikeOf('Mara', DAY);
    await insertRow(hike, 'OVERDUE', 2);

    await run('DELETE FROM hike WHERE id = $1', [hike]);
    expect(await alertsOf(hike)).toEqual([]);
  });
});

describe('hikeAlerts dao, raising the alerts', () => {
  it('raises an overdue alert once for each level, with its moment and the email still to send', async () => {
    const hike = await hikeOf('Mara', DAY);
    const createdAt = at('2090-07-18T17:01:00Z');

    expect(await hikeAlerts.insertOverdue({ hikeId: hike, hoursLate: 2, createdAt })).toBe(true);
    expect(await hikeAlerts.insertOverdue({ hikeId: hike, hoursLate: 2, createdAt: at('2090-07-18T17:02:00Z') })).toBe(false);
    expect(await hikeAlerts.insertOverdue({ hikeId: hike, hoursLate: 3, createdAt: at('2090-07-18T18:01:00Z') })).toBe(true);

    expect(await alertsOf(hike)).toEqual([
      { id: expect.any(Number), kind: 'OVERDUE', hoursLate: 2, createdAt, emailedAt: null },
      { id: expect.any(Number), kind: 'OVERDUE', hoursLate: 3, createdAt: at('2090-07-18T18:01:00Z'), emailedAt: null },
    ]);
  });

  it('raises no overdue alert for a hike that is finished, nor for one that does not exist', async () => {
    const hike = await hikeOf('Mara', DAY);
    await finish(hike, '2090-07-18T17:00:00Z');
    const createdAt = at('2090-07-18T17:01:00Z');

    expect(await hikeAlerts.insertOverdue({ hikeId: hike, hoursLate: 2, createdAt })).toBe(false);
    expect(await hikeAlerts.insertOverdue({ hikeId: 999999999, hoursLate: 2, createdAt })).toBe(false);
    expect(await alertsOf(hike)).toEqual([]);
  });

  it('raises the "hiker returned" alert of a hike once', async () => {
    const hike = await hikeOf('Mara', DAY);
    const createdAt = at('2090-07-18T18:30:00Z');

    expect(await hikeAlerts.insertReturned({ hikeId: hike, createdAt })).toBe(true);
    expect(await hikeAlerts.insertReturned({ hikeId: hike, createdAt: at('2090-07-18T18:31:00Z') })).toBe(false);

    expect(await alertsOf(hike)).toEqual([
      { id: expect.any(Number), kind: 'RETURNED', hoursLate: null, createdAt, emailedAt: null },
    ]);
  });

  it('finds the finished hikes that had overdue alerts and have no "hiker returned" alert yet', async () => {
    const createdAt = at('2090-07-18T17:01:00Z');
    const toTell = await hikeOf('Mara', DAY);
    const told = await hikeOf('Luca', DAY);
    const backInTime = await hikeOf('Anna', DAY);
    const stillOut = await hikeOf('Pietro', DAY);
    for (const hikeId of [toTell, told, stillOut]) await hikeAlerts.insertOverdue({ hikeId, hoursLate: 2, createdAt });
    for (const hikeId of [toTell, told, backInTime]) await finish(hikeId, '2090-07-18T18:00:00Z');
    await hikeAlerts.insertReturned({ hikeId: told, createdAt });

    const rows = ours(await hikeAlerts.findFinishedWithoutReturnedAlert(), [toTell, told, backInTime, stillOut], 'id');

    expect(rows).toEqual([{ id: toTell }]);
  });
});

describe('hikeAlerts dao, the emails to the warden', () => {
  it('finds the alerts not emailed yet, by hike and oldest first, with the hike and the hiker', async () => {
    const mara = await newUser('Mara', 'HIKER', 'Rossi');
    const first = await newHike(mara, {
      ...DAY, start: 'Pian del Re', destination: 'Lago Chiaretto', passagePoints: ['Viso Mozzo', 'Colle Basso'],
    });
    const second = await hikeOf('Luca', DAY);
    await hikeAlerts.insertOverdue({ hikeId: second, hoursLate: 2, createdAt: at('2090-07-18T17:01:00Z') });
    await hikeAlerts.insertOverdue({ hikeId: first, hoursLate: 2, createdAt: at('2090-07-18T17:01:00Z') });
    await hikeAlerts.insertOverdue({ hikeId: first, hoursLate: 3, createdAt: at('2090-07-18T18:01:00Z') });

    const rows = ours(await hikeAlerts.findToEmail(), [first, second]);

    expect(rows.map(({ hikeId, hoursLate }) => [hikeId, hoursLate])).toEqual([[first, 2], [first, 3], [second, 2]]);
    expect(rows[0]).toEqual({
      id: expect.any(Number),
      hikeId: first,
      kind: 'OVERDUE',
      hoursLate: 2,
      overdueEmailed: false,
      start: 'Pian del Re',
      destination: 'Lago Chiaretto',
      route: 'Ridge path',
      passagePoints: ['Viso Mozzo', 'Colle Basso'],
      departureAt: at(DAY.departureAt),
      returnAt: at(DAY.returnAt),
      finishedAt: null,
      firstName: 'Mara',
      lastName: 'Rossi',
    });
  });

  it('marks the emails dealt with once, and then says that the warden was told about the hike', async () => {
    const hike = await hikeOf('Mara', DAY);
    await hikeAlerts.insertOverdue({ hikeId: hike, hoursLate: 2, createdAt: at('2090-07-18T17:01:00Z') });
    const [{ id: firstAlert }] = await alertsOf(hike);
    const emailedAt = at('2090-07-18T17:01:30Z');

    await hikeAlerts.markEmailed({ ids: [firstAlert], emailedAt });
    await hikeAlerts.markEmailed({ ids: [firstAlert], emailedAt: at('2090-07-18T18:00:00Z') });
    await hikeAlerts.insertOverdue({ hikeId: hike, hoursLate: 3, createdAt: at('2090-07-18T18:01:00Z') });

    expect((await alertsOf(hike)).map((alert) => alert.emailedAt)).toEqual([emailedAt, null]);
    expect(ours(await hikeAlerts.findToEmail(), [hike])).toEqual([
      expect.objectContaining({ hikeId: hike, hoursLate: 3, overdueEmailed: true }),
    ]);
  });

  it('gives the moment the hike was finished and its "hiker returned" alert', async () => {
    const hike = await hikeOf('Mara', DAY);
    await hikeAlerts.insertOverdue({ hikeId: hike, hoursLate: 2, createdAt: at('2090-07-18T17:01:00Z') });
    await finish(hike, '2090-07-18T17:40:00Z');
    await hikeAlerts.insertReturned({ hikeId: hike, createdAt: at('2090-07-18T17:41:00Z') });

    expect(ours(await hikeAlerts.findToEmail(), [hike]).map(({ kind, hoursLate, finishedAt }) => ({ kind, hoursLate, finishedAt })))
      .toEqual([
        { kind: 'OVERDUE', hoursLate: 2, finishedAt: at('2090-07-18T17:40:00Z') },
        { kind: 'RETURNED', hoursLate: null, finishedAt: at('2090-07-18T17:40:00Z') },
      ]);
  });
});

describe('hikeAlerts dao, the pop-up of the staff', () => {
  it('gives each open hike with alerts once, with its latest alert, the longest delay first', async () => {
    const mara = await newUser('Mara', 'HIKER', 'Rossi');
    const twoHours = await newHike(mara, { ...DAY, destination: 'Lago Chiaretto' });
    const fiveHours = await hikeOf('Luca', DAY);
    // as late as twoHours, but expected back earlier: before it
    const earlier = await hikeOf('Anna', { departureAt: '2090-07-18T05:00:00Z', returnAt: '2090-07-18T14:00:00Z' });
    const finished = await hikeOf('Pietro', DAY);
    const createdAt = at('2090-07-18T22:01:00Z');
    await hikeAlerts.insertOverdue({ hikeId: twoHours, hoursLate: 2, createdAt });
    for (const hoursLate of [2, 3, 4, 5]) await hikeAlerts.insertOverdue({ hikeId: fiveHours, hoursLate, createdAt });
    await hikeAlerts.insertOverdue({ hikeId: earlier, hoursLate: 2, createdAt });
    await hikeAlerts.insertOverdue({ hikeId: finished, hoursLate: 6, createdAt });
    await finish(finished, '2090-07-18T22:30:00Z');

    const rows = ours(await hikeAlerts.findOpenOverdue(), [twoHours, fiveHours, earlier, finished]);

    expect(rows.map(({ hikeId, hoursLate }) => [hikeId, hoursLate])).toEqual([[fiveHours, 5], [earlier, 2], [twoHours, 2]]);
    const [{ id: alertId }] = await alertsOf(twoHours);
    expect(rows[2]).toEqual({
      alertId,
      hoursLate: 2,
      hikeId: twoHours,
      destination: 'Lago Chiaretto',
      returnAt: at(DAY.returnAt),
      hikerId: mara,
      firstName: 'Mara',
      lastName: 'Rossi',
    });
  });

  it('gives the "hiker returned" alerts raised from a moment on, the newest first', async () => {
    const mara = await newUser('Mara', 'HIKER', 'Rossi');
    const old = await hikeOf('Luca', DAY);
    const atTheLimit = await newHike(mara, { ...DAY, destination: 'Lago Chiaretto' });
    const newest = await hikeOf('Anna', DAY);
    for (const hikeId of [old, atTheLimit, newest]) await finish(hikeId, '2090-07-18T17:30:00Z');
    await hikeAlerts.insertReturned({ hikeId: old, createdAt: at('2090-07-18T17:59:59Z') });
    await hikeAlerts.insertReturned({ hikeId: atTheLimit, createdAt: at('2090-07-18T18:00:00Z') });
    await hikeAlerts.insertReturned({ hikeId: newest, createdAt: at('2090-07-18T19:00:00Z') });

    const rows = ours(await hikeAlerts.findReturnedSince(at('2090-07-18T18:00:00Z')), [old, atTheLimit, newest]);

    expect(rows.map(({ hikeId }) => hikeId)).toEqual([newest, atTheLimit]);
    const [{ id: alertId }] = await alertsOf(atTheLimit);
    expect(rows[1]).toEqual({
      alertId,
      hikeId: atTheLimit,
      destination: 'Lago Chiaretto',
      returnAt: at(DAY.returnAt),
      finishedAt: at('2090-07-18T17:30:00Z'),
      hikerId: mara,
      firstName: 'Mara',
      lastName: 'Rossi',
    });
  });
});

describe('hikes dao, the candidates of the check (MH-24)', () => {
  // The check at 21:00 on 18 July 2090 (UTC) asks for the hikes expected back by 19:00, 2 hours before.
  const now = at('2090-07-18T21:00:00Z');
  const expectedBackBy = at('2090-07-18T19:00:00Z');

  it('gives the started hikes that are not finished and are 2 hours late or more, the earliest return first', async () => {
    const atTheLimit = await hikeOf('Mara', { departureAt: '2090-07-18T10:00:00Z', returnAt: '2090-07-18T19:00:00Z' });
    const later = await hikeOf('Luca', { departureAt: '2090-07-18T10:00:00Z', returnAt: '2090-07-18T19:01:00Z' });
    const muchLater = await hikeOf('Anna', { departureAt: '2090-07-18T06:00:00Z', returnAt: '2090-07-18T12:00:00Z' });
    const finished = await hikeOf('Pietro', { departureAt: '2090-07-18T06:00:00Z', returnAt: '2090-07-18T12:00:00Z' });
    await finish(finished, '2090-07-18T20:00:00Z');
    const fiveHoursAlerted = await hikeOf('Giulia', { departureAt: '2090-07-18T06:00:00Z', returnAt: '2090-07-18T15:00:00Z' });
    await hikeAlerts.insertOverdue({ hikeId: fiveHoursAlerted, hoursLate: 5, createdAt: now });

    const rows = ours(await hikes.findStartedUnfinished({ now, expectedBackBy }), [atTheLimit, later, muchLater, finished, fiveHoursAlerted], 'id');

    expect(rows.map(({ id }) => id)).toEqual([muchLater, fiveHoursAlerted, atTheLimit]);
    expect(rows[2]).toMatchObject({
      id: atTheLimit,
      start: null,
      destination: 'Passo Alpe Lunga',
      departureAt: at('2090-07-18T10:00:00Z'),
      returnAt: at('2090-07-18T19:00:00Z'),
      finishedAt: null,
    });
  });

  it('leaves out a hike that already had the last alert, at 6 hours', async () => {
    const lastAlerted = await hikeOf('Mara', { departureAt: '2090-07-18T05:00:00Z', returnAt: '2090-07-18T12:00:00Z' });
    await hikeAlerts.insertOverdue({ hikeId: lastAlerted, hoursLate: 6, createdAt: now });
    const neverAlerted = await hikeOf('Luca', { departureAt: '2090-07-18T05:00:00Z', returnAt: '2090-07-18T12:00:00Z' });

    const rows = ours(await hikes.findStartedUnfinished({ now, expectedBackBy }), [lastAlerted, neverAlerted], 'id');

    expect(rows.map(({ id }) => id)).toEqual([neverAlerted]);
  });

  it('leaves out a hike that has not started yet', async () => {
    const notStarted = await hikeOf('Mara', { departureAt: '2090-07-18T21:00:01Z', returnAt: '2090-07-18T23:00:00Z' });

    const rows = ours(await hikes.findStartedUnfinished({ now, expectedBackBy: at('2090-07-19T00:00:00Z') }), [notStarted], 'id');

    expect(rows).toEqual([]);
  });
});

describe('users dao, the wardens to email (MH-24)', () => {
  it('gives the wardens with their email, and nobody else', async () => {
    const first = await newUser('Paolo', 'WARDEN', 'Ferri');
    await newUser('Elena', 'EMPLOYEE', 'Neri');
    await newUser('Mara', 'HIKER', 'Rossi');
    const second = await newUser('Sara', 'WARDEN', 'Conti');
    expect(first).toBeLessThan(second);

    const wardens = (await users.findWardens()).filter(({ email }) => email.startsWith('mh24-dao-'));

    expect(wardens).toEqual([
      { firstName: 'Paolo', lastName: 'Ferri', email: 'mh24-dao-paolo@example.com' },
      { firstName: 'Sara', lastName: 'Conti', email: 'mh24-dao-sara@example.com' },
    ]);
  });
});
