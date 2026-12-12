// MH-24 the emails to the warden about the hikes that are not back (emails 7, 8 and 9 of the emails mockup):
// the check, the database, the use case and nodemailer are real; only the external email service is replaced by
// the local inbox helper. The server uses the real clock, so the hikes are inserted directly around the real now.
// Other tests may leave a warden (the seed) or hikes in the database: the assertions only look at the emails
// about the hikers made here, and at the wardens made here among the receivers.
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { startSmtpInbox } from '../helpers/smtpInbox.js';
import { clock } from '../../src/clock.js';
import { moment } from '../../src/domain/emailLayout.js';
import { hash } from '../../src/passwordHasher.js';
import { makeCheckOverdueHikes } from '../../src/usecases/checkOverdueHikes.js';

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
const hikeAlerts = await import('../../src/dao/hikeAlerts.js');
const hikes = await import('../../src/dao/hikes.js');
const users = await import('../../src/dao/users.js');
const { makeMailer } = await import('../../src/mailer.js');

const PASSWORD = 'password123';
const EMAIL_PATTERN = 'mh24-email-%@example.com';
const WARDENS = ['mh24-email-warden1@example.com', 'mh24-email-warden2@example.com'];
const HIKER = 'Greta Valsecchi';
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

const clean = async () => {
  // the alerts go with their hike (ON DELETE CASCADE)
  await run('DELETE FROM hike WHERE hiker_id IN (SELECT id FROM app_user WHERE email LIKE $1)', [EMAIL_PATTERN]);
  await run('DELETE FROM app_user WHERE email LIKE $1', [EMAIL_PATTERN]);
};

const newUser = async (role, email, firstName = 'Paolo', lastName = 'Ferri') => (await users.insert({
  firstName, lastName, email, phone: null, role, passwordHash: await hash(PASSWORD),
})).id;

// The hiker Greta Valsecchi, logged in, so that she can end her hike.
const loginHiker = async () => {
  const email = 'mh24-email-hiker@example.com';
  const id = await newUser('HIKER', email, 'Greta', 'Valsecchi');
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password: PASSWORD }).expect(200);
  return { agent, id };
};

// A hike that left 6 hours before its expected return, which is `lateBy` milliseconds ago.
const newHike = async (hikerId, lateBy, { start = null, passagePoints = ['Viso Mozzo', 'Colle Basso'] } = {}) => {
  const returnAt = new Date(Date.now() - lateBy);
  const departureAt = new Date(returnAt.getTime() - 6 * HOUR);
  const { id } = await get(
    `INSERT INTO hike (hiker_id, start_point, destination, route, passage_points, departure_at, return_at)
     VALUES ($1, $2, 'Lago Chiaretto', 'Via the ridge', $3, $4, $5) RETURNING id`,
    [hikerId, start, passagePoints, departureAt, returnAt],
  );
  return { id, departureAt, returnAt };
};

const raiseAlert = (hikeId, hoursLate, emailed) => run(
  `INSERT INTO hike_alert (hike_id, kind, hours_late, emailed_at)
   VALUES ($1, 'OVERDUE', $2, CASE WHEN $3 THEN CURRENT_TIMESTAMP END)`,
  [hikeId, hoursLate, emailed],
);

const alertsOf = (hikeId) => all(
  `SELECT kind, hours_late AS "hoursLate", emailed_at IS NOT NULL AS "emailed"
   FROM hike_alert WHERE hike_id = $1 ORDER BY id`,
  [hikeId],
);

const emailsAbout = () => inbox.emails.filter(({ subject }) => subject.includes(HIKER));
const toLocal = (instant) => clock.localDateTime(instant.getTime(), config.hutTimeZone);
const when = (instant) => moment(toLocal(instant));

// The check as app.js wires it, with one of its parts replaced to bring about a case that the clock cannot.
const checkWith = (parts) => makeCheckOverdueHikes({
  hikes, hikeAlerts, users, clock, mailer: makeMailer(config.mail), hutTimeZone: config.hutTimeZone, ...parts,
});

beforeEach(async () => {
  await clean();
  inbox.clear();
  for (const email of WARDENS) await newUser('WARDEN', email);
  await newUser('EMPLOYEE', 'mh24-email-employee@example.com', 'Elena', 'Neri');
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  await clean();
  await close();
  await inbox.stop();
});

describe('MH-24 overdue hike email delivery', () => {
  it('reaches all the wardens in one email at 2 hours late, with the details of the hike', async () => {
    const { id: hikerId } = await loginHiker();
    const hike = await newHike(hikerId, 2 * HOUR + 10 * MINUTE);

    await checkOverdueHikes();

    expect(emailsAbout()).toHaveLength(1);
    const [email] = emailsAbout();
    expect(email.envelope.from).toBe('no-reply@quota.example');
    expect(email.envelope.to).toEqual(expect.arrayContaining(WARDENS));
    expect(email.envelope.to).not.toContain('mh24-email-employee@example.com');
    expect(email.envelope.to).not.toContain('mh24-email-hiker@example.com');
    expect(email.subject).toBe(`Overdue hiker: ${HIKER} (2 h late)`);
    for (const detail of [
      `${HIKER} is 2 hours late`,
      'The hike has not been marked as ended.',
      `Hiker: ${HIKER}`,
      'Starting point: Rifugio Alpe Lunga',
      'Hike destination: Lago Chiaretto',
      'Return to: Rifugio Alpe Lunga',
      'Route: Via the ridge',
      `Departure: ${when(hike.departureAt)}`,
      `Expected return: ${when(hike.returnAt)}`,
      '- Viso Mozzo\n- Colle Basso',
      'Next alert in 1 hour if the hike is still open.',
    ]) {
      expect(email.text).toContain(detail);
    }
    expect(email.html).toContain('Viso Mozzo<br>Colle Basso');
    expect(await alertsOf(hike.id)).toEqual([{ kind: 'OVERDUE', hoursLate: 2, emailed: true }]);
  });

  it('names the starting point of a hike that has one, without the "Return to" row', async () => {
    const { id: hikerId } = await loginHiker();
    await newHike(hikerId, 2 * HOUR + 10 * MINUTE, { start: 'Pian del Re', passagePoints: [] });

    await checkOverdueHikes();

    const [email] = emailsAbout();
    expect(email.text).toContain('Starting point: Pian del Re');
    expect(email.text).not.toContain('Return to:');
    expect(email.text).not.toContain('Passage points');
  });

  it('is not sent again by the next checks of the same hour', async () => {
    const { id: hikerId } = await loginHiker();
    await newHike(hikerId, 2 * HOUR + 10 * MINUTE);

    await checkOverdueHikes();
    await checkOverdueHikes();

    expect(emailsAbout()).toHaveLength(1);
  });

  it('is sent again an hour later with the new delay', async () => {
    const { id: hikerId } = await loginHiker();
    const hike = await newHike(hikerId, 3 * HOUR + 10 * MINUTE);
    await raiseAlert(hike.id, 2, true);

    await checkOverdueHikes();

    expect(emailsAbout().map(({ subject }) => subject)).toEqual([`Overdue hiker: ${HIKER} (3 h late)`]);
  });

  it('says at 6 hours that it is the last alert, and nothing comes after it', async () => {
    const { id: hikerId } = await loginHiker();
    await newHike(hikerId, 6 * HOUR + 10 * MINUTE);

    await checkOverdueHikes();
    await checkOverdueHikes();

    expect(emailsAbout()).toHaveLength(1);
    const [email] = emailsAbout();
    expect(email.subject).toBe(`Last alert: ${HIKER} (6 h late)`);
    expect(email.text).toContain('This is the last alert for this hike.');
    expect(email.text).not.toContain('Next alert');
  });

  it('after the server was down, is one email with the current delay, not one for each missed hour (#52)', async () => {
    const { id: hikerId } = await loginHiker();
    const hike = await newHike(hikerId, 4 * HOUR + 10 * MINUTE);
    await raiseAlert(hike.id, 2, false);
    await raiseAlert(hike.id, 3, false);

    await checkOverdueHikes();

    expect(emailsAbout().map(({ subject }) => subject)).toEqual([`Overdue hiker: ${HIKER} (4 h late)`]);
    expect((await alertsOf(hike.id)).map(({ emailed }) => emailed)).toEqual([true, true, true]);
  });
});

describe('MH-24 hiker returned email delivery (#69)', () => {
  it('reaches the wardens when the hiker ends the hike after an alert, and then no more alerts are sent', async () => {
    const { agent: hiker, id: hikerId } = await loginHiker();
    const hike = await newHike(hikerId, 2 * HOUR + 10 * MINUTE);
    await checkOverdueHikes();
    inbox.clear();

    await hiker.post(`/api/hikes/${hike.id}/finish`).expect(200);
    const [{ finishedAt }] = await all('SELECT finished_at AS "finishedAt" FROM hike WHERE id = $1', [hike.id]);
    await checkOverdueHikes();
    await checkOverdueHikes();

    expect(emailsAbout()).toHaveLength(1);
    const [email] = emailsAbout();
    expect(email.envelope.to).toEqual(expect.arrayContaining(WARDENS));
    expect(email.subject).toBe(`Hiker returned: ${HIKER}`);
    for (const detail of [
      `${HIKER} is back safely`,
      'The hiker has ended the hike. The emergency is solved: you can stop any safety procedure you have started.',
      `Hiker: ${HIKER}`,
      'Hike destination: Lago Chiaretto',
      `Expected return: ${when(hike.returnAt)}`,
      `Back on: ${when(finishedAt)}`,
      'No more alerts are sent for this hike.',
    ]) {
      expect(email.text).toContain(detail);
    }
  });

  it('is not sent for a hike ended before it was overdue', async () => {
    const { agent: hiker, id: hikerId } = await loginHiker();
    const hike = await newHike(hikerId, HOUR);

    await hiker.post(`/api/hikes/${hike.id}/finish`).expect(200);
    await checkOverdueHikes();

    expect(emailsAbout()).toEqual([]);
    expect(await alertsOf(hike.id)).toEqual([]);
  });
});

describe('MH-24 alert emails that cannot be sent', () => {
  it('when the email service refuses it, the alert stays to send and goes out at the next check', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { id: hikerId } = await loginHiker();
    const hike = await newHike(hikerId, 2 * HOUR + 10 * MINUTE);
    inbox.refuse = true;

    await checkOverdueHikes();

    expect(inbox.emails).toEqual([]);
    expect(log).toHaveBeenCalledWith(
      `The email about the alert of hike ${hike.id} was not sent:`,
      expect.objectContaining({ responseCode: 550 }),
    );
    expect(await alertsOf(hike.id)).toEqual([{ kind: 'OVERDUE', hoursLate: 2, emailed: false }]);

    inbox.refuse = false;
    await checkOverdueHikes();

    expect(emailsAbout().map(({ subject }) => subject)).toEqual([`Overdue hiker: ${HIKER} (2 h late)`]);
    expect(await alertsOf(hike.id)).toEqual([{ kind: 'OVERDUE', hoursLate: 2, emailed: true }]);
  });

  it('when the hut has no warden, nothing is sent and the alert waits for one', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { id: hikerId } = await loginHiker();
    const hike = await newHike(hikerId, 2 * HOUR + 10 * MINUTE);
    // The seed may have left a warden in the test database: here the hut has none.
    const noWarden = checkWith({ users: { findWardens: async () => [] } });

    await noWarden();

    expect(emailsAbout()).toEqual([]);
    expect(log).toHaveBeenCalledWith(`The alert of hike ${hike.id} was not emailed: the hut has no warden.`);
    expect(await alertsOf(hike.id)).toEqual([{ kind: 'OVERDUE', hoursLate: 2, emailed: false }]);

    await checkOverdueHikes();

    expect(emailsAbout()).toHaveLength(1);
    expect(await alertsOf(hike.id)).toEqual([{ kind: 'OVERDUE', hoursLate: 2, emailed: true }]);
  });

  it('a hike ended while the check runs gets no overdue email, nor a "hiker returned" one', async () => {
    const { id: hikerId } = await loginHiker();
    const hike = await newHike(hikerId, 2 * HOUR + 10 * MINUTE);
    // The hiker ends the hike after the check raised the alert, just before it looks for the emails to send.
    const endedMeanwhile = checkWith({
      hikeAlerts: {
        ...hikeAlerts,
        findToEmail: async () => {
          await hikes.finish({ hikeId: hike.id, hikerId, finishedAt: clock.startOfMinute(Date.now()) });
          return hikeAlerts.findToEmail();
        },
      },
    });

    await endedMeanwhile();

    expect(emailsAbout()).toEqual([]);
    expect(await alertsOf(hike.id)).toEqual([{ kind: 'OVERDUE', hoursLate: 2, emailed: false }]);

    await checkOverdueHikes();

    // The warden never heard that the hiker was late, so they are not told that the hiker is back.
    expect(emailsAbout()).toEqual([]);
    expect(await alertsOf(hike.id)).toEqual([
      { kind: 'OVERDUE', hoursLate: 2, emailed: true },
      { kind: 'RETURNED', hoursLate: null, emailed: true },
    ]);
  });
});
