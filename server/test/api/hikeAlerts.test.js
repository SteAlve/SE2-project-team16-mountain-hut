// MH-24 Identify overdue hikers, through the whole server and the test database: the check of the hikes that
// are not back (checkOverdueHikes, as app.js wires it and index.js runs it every minute), the pop-up of the
// staff (GET /api/staff/hike-alerts) and the state of each hike on Active hikes (GET /api/staff/hikes/active).
// The server uses the real clock, so the hikes are inserted directly around the real now (a hiker cannot
// register a hike that already started). The check also emails the warden: the emails go to the local inbox
// helper and are tested in hikeAlertEmails.test.js. Other tests may leave hikes and wardens in the database:
// the assertions only look at the hikes made here.
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import pg from 'pg';
import request from 'supertest';
import { startSmtpInbox } from '../helpers/smtpInbox.js';
import { clock } from '../../src/clock.js';
import { hash } from '../../src/passwordHasher.js';

const inbox = await startSmtpInbox();

// config.js reads these when it is first imported, so the files of src/ that read it are imported after.
Object.assign(process.env, {
  SMTP_HOST: '127.0.0.1',
  SMTP_PORT: String(inbox.port),
  SMTP_USER: '',
  SMTP_PASSWORD: '',
  MAIL_FROM: 'QUOTA <no-reply@quota.example>',
});
const { app, checkOverdueHikes } = await import('../../src/app.js');
const { config } = await import('../../src/config.js');
const { all, close, get, run } = await import('../../src/dao/db.js');
const users = await import('../../src/dao/users.js');

const PASSWORD = 'password123';
const EMAIL_PATTERN = 'mh24-api-%@example.com';
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

const clean = async () => {
  // the alerts go with their hike (ON DELETE CASCADE)
  await run('DELETE FROM hike WHERE hiker_id IN (SELECT id FROM app_user WHERE email LIKE $1)', [EMAIL_PATTERN]);
  await run('DELETE FROM app_user WHERE email LIKE $1', [EMAIL_PATTERN]);
};

const login = async (role, suffix = role.toLowerCase(), firstName = 'Mara', lastName = 'Rossi') => {
  const email = `mh24-api-${suffix}@example.com`;
  const { id } = await users.insert({
    firstName, lastName, email, phone: null, role, passwordHash: await hash(PASSWORD),
  });
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password: PASSWORD }).expect(200);
  return { agent, id };
};

// A hike that left 6 hours before its expected return, which is `lateBy` milliseconds ago (negative: still to come).
const newHike = async (hikerId, lateBy, destination = 'Passo Alpe Lunga') => {
  const returnAt = new Date(Date.now() - lateBy);
  const departureAt = new Date(returnAt.getTime() - 6 * HOUR);
  const { id } = await get(
    `INSERT INTO hike (hiker_id, destination, route, departure_at, return_at)
     VALUES ($1, $2, 'Ridge path', $3, $4) RETURNING id`,
    [hikerId, destination, departureAt, returnAt],
  );
  return { id, departureAt, returnAt };
};

const alertsOf = (hikeId) => all(
  'SELECT kind, hours_late AS "hoursLate" FROM hike_alert WHERE hike_id = $1 ORDER BY id',
  [hikeId],
);

const toLocal = (instant) => clock.localDateTime(instant.getTime(), config.hutTimeZone);
const ours = (rows, ids, key = 'hikeId') => rows.filter((row) => ids.includes(row[key]));
const popUp = async (agent) => (await agent.get('/api/staff/hike-alerts').expect(200)).body;

beforeEach(async () => {
  await clean();
  inbox.clear();
});
afterAll(async () => {
  await clean();
  await close();
  await inbox.stop();
});

describe('MH-24 the check of the overdue hikes', () => {
  it('raises nothing for a hike on time or less than 2 hours late', async () => {
    const { id: onTimeHiker } = await login('HIKER', 'on-time');
    const { id: lateHiker } = await login('HIKER', 'late');
    const onTime = await newHike(onTimeHiker, -HOUR);
    const late = await newHike(lateHiker, 2 * HOUR - 10 * MINUTE);

    await checkOverdueHikes();

    expect(await alertsOf(onTime.id)).toEqual([]);
    expect(await alertsOf(late.id)).toEqual([]);
  });

  it('raises the alert at 2 hours late, only once, also when two checks run at the same time', async () => {
    const { id: hikerId } = await login('HIKER');
    const hike = await newHike(hikerId, 2 * HOUR + 10 * MINUTE);

    const blocker = new pg.Client({ connectionString: config.databaseUrl });
    let checks = [];
    await blocker.connect();
    try {
      // Another transaction holds the row of the hike: the INSERT of the alert of each check must wait for it
      // (the foreign key of hike_alert locks the hike), so the two checks really insert at the same time.
      await blocker.query('BEGIN');
      await blocker.query('SELECT id FROM hike WHERE id = $1 FOR UPDATE', [hike.id]);
      checks = [checkOverdueHikes(), checkOverdueHikes()];
      let waiting = 0;
      for (let attempt = 0; attempt < 2000 && waiting !== 2; attempt += 1) {
        ({ count: waiting } = await get(`
          SELECT COUNT(*)::INTEGER AS count FROM pg_stat_activity
          WHERE datname = current_database() AND pid <> pg_backend_pid()
            AND cardinality(pg_blocking_pids(pid)) > 0
            AND pid IN (
              SELECT pid FROM pg_locks
              WHERE relation = 'hike_alert'::REGCLASS AND mode = 'RowExclusiveLock' AND granted
            )
        `));
      }
      expect(waiting, 'Both INSERTs of the alert must be waiting on the row lock').toBe(2);
    } finally {
      await blocker.query('ROLLBACK');
      await blocker.end();
      await Promise.allSettled(checks);
    }
    await Promise.all(checks);
    await checkOverdueHikes();

    expect(await alertsOf(hike.id)).toEqual([{ kind: 'OVERDUE', hoursLate: 2 }]);
  });

  it('after the server was down, raises one alert at the current delay, not one for each missed hour (#52)', async () => {
    const { id: hikerId } = await login('HIKER');
    const hike = await newHike(hikerId, 4 * HOUR + 20 * MINUTE);

    const result = await checkOverdueHikes();

    expect(result.overdueRaised).toBeGreaterThanOrEqual(1);
    expect(await alertsOf(hike.id)).toEqual([{ kind: 'OVERDUE', hoursLate: 4 }]);
  });

  it('raises the next level an hour later, keeping the earlier alerts', async () => {
    const { id: hikerId } = await login('HIKER');
    const hike = await newHike(hikerId, 3 * HOUR + 10 * MINUTE);
    await run("INSERT INTO hike_alert (hike_id, kind, hours_late) VALUES ($1, 'OVERDUE', 2)", [hike.id]);

    await checkOverdueHikes();

    expect(await alertsOf(hike.id)).toEqual([{ kind: 'OVERDUE', hoursLate: 2 }, { kind: 'OVERDUE', hoursLate: 3 }]);
  });

  it('stops at 6 hours: the last alert, and none after it however late the hike is', async () => {
    const { id: hikerId } = await login('HIKER');
    const hike = await newHike(hikerId, 9 * HOUR);

    await checkOverdueHikes();
    await checkOverdueHikes();

    expect(await alertsOf(hike.id)).toEqual([{ kind: 'OVERDUE', hoursLate: 6 }]);
  });

  it('raises "hiker returned" when the hiker ends a hike that had alerts, and nothing more after it (#69)', async () => {
    const { agent: hiker, id: hikerId } = await login('HIKER');
    const hike = await newHike(hikerId, 3 * HOUR + 10 * MINUTE);
    await checkOverdueHikes();

    await hiker.post(`/api/hikes/${hike.id}/finish`).expect(200);
    await checkOverdueHikes();
    await checkOverdueHikes();

    expect(await alertsOf(hike.id)).toEqual([{ kind: 'OVERDUE', hoursLate: 3 }, { kind: 'RETURNED', hoursLate: null }]);
  });

  it('raises nothing for a hike ended before it was overdue', async () => {
    const { agent: hiker, id: hikerId } = await login('HIKER');
    const hike = await newHike(hikerId, HOUR);

    await hiker.post(`/api/hikes/${hike.id}/finish`).expect(200);
    await checkOverdueHikes();

    expect(await alertsOf(hike.id)).toEqual([]);
  });
});

describe('MH-24 the pop-up of the staff, GET /api/staff/hike-alerts', () => {
  it.each(['EMPLOYEE', 'WARDEN'])('shows the %s the overdue hike with its hiker and delay', async (role) => {
    const { id: hikerId } = await login('HIKER', 'hiker', 'Greta', 'Valsecchi');
    const { agent } = await login(role);
    const hike = await newHike(hikerId, 2 * HOUR + 10 * MINUTE, 'Lago Chiaretto');
    await checkOverdueHikes();

    const { overdue, returned } = await popUp(agent);

    expect(ours(overdue, [hike.id])).toEqual([{
      alertId: expect.any(Number),
      hikeId: hike.id,
      hiker: { id: hikerId, firstName: 'Greta', lastName: 'Valsecchi' },
      destination: 'Lago Chiaretto',
      returnAt: toLocal(hike.returnAt),
      hoursLate: 2,
      isLast: false,
    }]);
    expect(ours(returned, [hike.id])).toEqual([]);
  });

  it('shows each hike once with its latest alert, the longest delay first, and the last alert at 6 hours', async () => {
    const { agent } = await login('EMPLOYEE');
    const { id: first } = await login('HIKER', 'first');
    const { id: second } = await login('HIKER', 'second');
    const { id: third } = await login('HIKER', 'third');
    const twoHours = await newHike(first, 2 * HOUR + 10 * MINUTE);
    const fourHours = await newHike(second, 4 * HOUR + 10 * MINUTE);
    const lastAlert = await newHike(third, 8 * HOUR);
    await run("INSERT INTO hike_alert (hike_id, kind, hours_late) VALUES ($1, 'OVERDUE', 2), ($1, 'OVERDUE', 3)", [fourHours.id]);
    await checkOverdueHikes();

    const overdue = ours((await popUp(agent)).overdue, [twoHours.id, fourHours.id, lastAlert.id]);

    expect(overdue.map(({ hikeId, hoursLate, isLast }) => [hikeId, hoursLate, isLast])).toEqual([
      [lastAlert.id, 6, true],
      [fourHours.id, 4, false],
      [twoHours.id, 2, false],
    ]);
  });

  it('when the hiker ends the hike: the hike leaves the overdue ones, and "hiker returned" is shown at the next check', async () => {
    const { agent: hiker, id: hikerId } = await login('HIKER', 'hiker', 'Greta', 'Valsecchi');
    const { agent: staff } = await login('WARDEN');
    const hike = await newHike(hikerId, 3 * HOUR + 10 * MINUTE, 'Lago Chiaretto');
    await checkOverdueHikes();
    expect(ours((await popUp(staff)).overdue, [hike.id])).toHaveLength(1);

    const finished = await hiker.post(`/api/hikes/${hike.id}/finish`).expect(200);
    const beforeTheCheck = await popUp(staff);
    expect(ours(beforeTheCheck.overdue, [hike.id])).toEqual([]);
    expect(ours(beforeTheCheck.returned, [hike.id])).toEqual([]);

    await checkOverdueHikes();
    const { overdue, returned } = await popUp(staff);

    expect(ours(overdue, [hike.id])).toEqual([]);
    expect(ours(returned, [hike.id])).toEqual([{
      alertId: expect.any(Number),
      hikeId: hike.id,
      hiker: { id: hikerId, firstName: 'Greta', lastName: 'Valsecchi' },
      destination: 'Lago Chiaretto',
      returnAt: toLocal(hike.returnAt),
      finishedAt: finished.body.finishedAt,
    }]);
  });

  it('shows the "hiker returned" alerts of the last 6 hours only, the newest first', async () => {
    const { agent } = await login('EMPLOYEE');
    const hikers = [];
    for (const suffix of ['old', 'recent', 'newest']) hikers.push((await login('HIKER', suffix)).id);
    const [old, recent, newest] = await Promise.all(hikers.map((hikerId) => newHike(hikerId, 10 * HOUR)));
    await run('UPDATE hike SET finished_at = $2 WHERE id = ANY($1::INTEGER[])', [[old.id, recent.id, newest.id], new Date(Date.now() - 7 * HOUR)]);
    const raised = (hikeId, ago) => run(
      `INSERT INTO hike_alert (hike_id, kind, hours_late, created_at, emailed_at)
       VALUES ($1, 'OVERDUE', 2, $2, $2), ($1, 'RETURNED', NULL, $3, $3)`,
      [hikeId, new Date(Date.now() - 8 * HOUR), new Date(Date.now() - ago)],
    );
    await raised(old.id, 6 * HOUR + 5 * MINUTE);
    await raised(recent.id, 5 * HOUR);
    await raised(newest.id, 10 * MINUTE);

    const { returned } = await popUp(agent);

    expect(ours(returned, [old.id, recent.id, newest.id]).map(({ hikeId }) => hikeId)).toEqual([newest.id, recent.id]);
  });

  it('refuses a hiker (403) and a visitor (401)', async () => {
    const { agent } = await login('HIKER');

    await agent.get('/api/staff/hike-alerts').expect(403);
    await request(app).get('/api/staff/hike-alerts').expect(401);
  });
});

describe('MH-24 the state of each hike on Active hikes', () => {
  it('shows each hike on time, late or overdue, with the minutes it is late', async () => {
    const { agent } = await login('EMPLOYEE');
    const { id: first } = await login('HIKER', 'first');
    const { id: second } = await login('HIKER', 'second');
    const { id: third } = await login('HIKER', 'third');
    const onTime = await newHike(first, -30 * MINUTE);
    const late = await newHike(second, 45 * MINUTE);
    const overdue = await newHike(third, 2 * HOUR + 5 * MINUTE);

    const response = await agent.get('/api/staff/hikes/active').expect(200);
    const states = ours(response.body, [onTime.id, late.id, overdue.id], 'id')
      .map(({ id, state, minutesLate }) => ({ id, state, minutesLate }));

    expect(states).toEqual([
      { id: overdue.id, state: 'OVERDUE', minutesLate: 125 },
      { id: late.id, state: 'LATE', minutesLate: 45 },
      { id: onTime.id, state: 'ON_TIME', minutesLate: 0 },
    ]);
  });

  it('keeps an overdue hike after its last alert until it is ended, and then takes it off', async () => {
    const { agent: hiker, id: hikerId } = await login('HIKER');
    const { agent: staff } = await login('WARDEN');
    const hike = await newHike(hikerId, 7 * HOUR);
    await checkOverdueHikes();
    const active = async () => ours((await staff.get('/api/staff/hikes/active').expect(200)).body, [hike.id], 'id');

    expect(await active()).toEqual([expect.objectContaining({ id: hike.id, state: 'OVERDUE', minutesLate: 420 })]);

    await hiker.post(`/api/hikes/${hike.id}/finish`).expect(200);
    expect(await active()).toEqual([]);
  });
});
