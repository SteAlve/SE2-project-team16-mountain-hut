// MH-24 Identify overdue hikers: the check of the hikes that are not back (checkOverdueHikes), on in-memory daos
// that behave like the queries of dao/hikes.js and dao/hikeAlerts.js, and a fake clock that moves between checks.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clock as realClock } from '../../src/clock.js';
import { makeCheckOverdueHikes } from '../../src/usecases/checkOverdueHikes.js';

const zone = 'Europe/Rome';
const day = '2090-07-17';
const local = (time, date = day) => realClock.at(date, time, zone);
const warden = { firstName: 'Paolo', lastName: 'Ferri', email: 'warden@quota.example' };

// Departure 07:30 and expected return 17:00 on 17 Jul 2090, local time of the hut: overdue from 19:00.
const hikeRow = (fields = {}) => ({
  id: 4,
  hikerId: 7,
  firstName: 'Mara',
  lastName: 'Rossi',
  start: null,
  destination: 'Passo Alpe Lunga',
  route: 'Ridge path',
  passagePoints: ['Colle Basso'],
  departureAt: local('07:30'),
  returnAt: local('17:00'),
  finishedAt: null,
  ...fields,
});

function setup({ hikeRows = [hikeRow()], wardens = [warden] } = {}) {
  const state = { hikes: hikeRows.map((h) => ({ ...h })), alerts: [], nextId: 1 };
  const hikeOf = (hikeId) => state.hikes.find((h) => h.id === hikeId);
  const hasAlert = (hikeId, kind, hoursLate = null) => state.alerts.some(
    (a) => a.hikeId === hikeId && a.kind === kind && (hoursLate === null || a.hoursLate === hoursLate),
  );
  const addAlert = (hikeId, kind, hoursLate, createdAt) => {
    state.alerts.push({ id: state.nextId++, hikeId, kind, hoursLate, createdAt, emailedAt: null });
  };

  const hikes = {
    // started, not finished, expected back by `expectedBackBy`, without the last alert yet
    findStartedUnfinished: vi.fn(async ({ now, expectedBackBy }) => state.hikes
      .filter((h) => h.departureAt <= now && h.finishedAt === null && h.returnAt <= expectedBackBy
        && !hasAlert(h.id, 'OVERDUE', 6))
      .sort((a, b) => a.returnAt - b.returnAt || a.id - b.id)
      .map((h) => ({ ...h }))),
  };

  const hikeAlerts = {
    // ON CONFLICT DO NOTHING, and nothing for a finished hike
    insertOverdue: vi.fn(async ({ hikeId, hoursLate, createdAt }) => {
      const hike = hikeOf(hikeId);
      if (hike === undefined || hike.finishedAt !== null || hasAlert(hikeId, 'OVERDUE', hoursLate)) return false;
      addAlert(hikeId, 'OVERDUE', hoursLate, createdAt);
      return true;
    }),
    insertReturned: vi.fn(async ({ hikeId, createdAt }) => {
      if (hasAlert(hikeId, 'RETURNED')) return false;
      addAlert(hikeId, 'RETURNED', null, createdAt);
      return true;
    }),
    findFinishedWithoutReturnedAlert: vi.fn(async () => state.hikes
      .filter((h) => h.finishedAt !== null && hasAlert(h.id, 'OVERDUE') && !hasAlert(h.id, 'RETURNED'))
      .sort((a, b) => a.id - b.id)
      .map(({ id }) => ({ id }))),
    findToEmail: vi.fn(async () => state.alerts
      .filter((a) => a.emailedAt === null)
      .sort((a, b) => a.hikeId - b.hikeId || a.id - b.id)
      .map((a) => {
        const hike = hikeOf(a.hikeId);
        return {
          id: a.id,
          hikeId: a.hikeId,
          kind: a.kind,
          hoursLate: a.hoursLate,
          overdueEmailed: state.alerts.some((s) => s.hikeId === a.hikeId && s.kind === 'OVERDUE' && s.emailedAt !== null),
          start: hike.start,
          destination: hike.destination,
          route: hike.route,
          passagePoints: hike.passagePoints,
          departureAt: hike.departureAt,
          returnAt: hike.returnAt,
          finishedAt: hike.finishedAt,
          firstName: hike.firstName,
          lastName: hike.lastName,
        };
      })),
    markEmailed: vi.fn(async ({ ids, emailedAt }) => {
      for (const alert of state.alerts) {
        if (ids.includes(alert.id) && alert.emailedAt === null) alert.emailedAt = emailedAt;
      }
    }),
  };

  const wardenList = [...wardens];
  const users = { findWardens: vi.fn(async () => wardenList.map((w) => ({ ...w }))) };
  const mailer = { send: vi.fn(async () => {}) };

  let now;
  const clock = { now: () => now, instant: realClock.instant, localDateTime: realClock.localDateTime };
  const check = makeCheckOverdueHikes({ hikes, hikeAlerts, users, clock, mailer, hutTimeZone: zone });
  const runAt = (time, date = day) => {
    now = local(time, date);
    return check();
  };
  const finishAt = (time, hikeId = 4) => {
    hikeOf(hikeId).finishedAt = local(time);
  };
  const subjects = () => mailer.send.mock.calls.map(([email]) => email.subject);

  return { state, hikes, hikeAlerts, users, wardenList, mailer, runAt, finishAt, subjects };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('checkOverdueHikes: the overdue alerts', () => {
  it('does nothing while the hike is less than 2 hours late', async () => {
    const { state, users, mailer, runAt } = setup();

    await expect(runAt('18:59')).resolves.toEqual({ overdueRaised: 0, returnedRaised: 0, emailsSent: 0 });
    expect(state.alerts).toEqual([]);
    expect(users.findWardens).not.toHaveBeenCalled();
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it('asks the dao for the hikes started by now and expected back 2 hours before now or earlier', async () => {
    const { hikes, runAt } = setup();

    await runAt('19:00');
    expect(hikes.findStartedUnfinished).toHaveBeenCalledWith({ now: local('19:00'), expectedBackBy: local('17:00') });
  });

  it('raises the alert at 2 hours, the instant included, and emails the warden', async () => {
    const { state, mailer, runAt } = setup();

    await expect(runAt('19:00')).resolves.toEqual({ overdueRaised: 1, returnedRaised: 0, emailsSent: 1 });
    expect(state.alerts).toEqual([
      { id: 1, hikeId: 4, kind: 'OVERDUE', hoursLate: 2, createdAt: local('19:00'), emailedAt: local('19:00') },
    ]);
    expect(mailer.send).toHaveBeenCalledTimes(1);
    const [email] = mailer.send.mock.calls[0];
    expect(email.to).toBe('warden@quota.example');
    expect(email.subject).toBe('Overdue hiker: Mara Rossi (2 h late)');
  });

  it('writes the times of the email in the local time of the hut, and names the hut for a hike without a start', async () => {
    const { mailer, runAt } = setup();

    await runAt('19:00');
    const { text } = mailer.send.mock.calls[0][0];
    expect(text).toContain('Starting point: Rifugio Alpe Lunga\nHike destination: Passo Alpe Lunga\nReturn to: Rifugio Alpe Lunga');
    expect(text).toContain('Route: Ridge path\nDeparture: 17 July 2090, 07:30\nExpected return: 17 July 2090, 17:00');
    expect(text).toContain('- Colle Basso');
    expect(text.endsWith('Next alert in 1 hour if the hike is still open.')).toBe(true);
  });

  it('raises the same alert once: a second check in the same hour does nothing', async () => {
    const { state, mailer, runAt } = setup();

    await runAt('19:00');
    await expect(runAt('19:01')).resolves.toEqual({ overdueRaised: 0, returnedRaised: 0, emailsSent: 0 });
    await expect(runAt('19:59')).resolves.toEqual({ overdueRaised: 0, returnedRaised: 0, emailsSent: 0 });
    expect(state.alerts).toHaveLength(1);
    expect(mailer.send).toHaveBeenCalledTimes(1);
  });

  it('raises one alert each hour, at 2, 3, 4, 5 and 6 hours, and none after the last', async () => {
    const { state, subjects, runAt } = setup();

    for (const time of ['19:00', '20:00', '21:00', '22:00', '23:00']) {
      await expect(runAt(time)).resolves.toEqual({ overdueRaised: 1, returnedRaised: 0, emailsSent: 1 });
    }
    await expect(runAt('00:00', '2090-07-18')).resolves.toEqual({ overdueRaised: 0, returnedRaised: 0, emailsSent: 0 });
    await expect(runAt('17:00', '2090-07-19')).resolves.toEqual({ overdueRaised: 0, returnedRaised: 0, emailsSent: 0 });

    expect(state.alerts.map((a) => a.hoursLate)).toEqual([2, 3, 4, 5, 6]);
    expect(subjects()).toEqual([
      'Overdue hiker: Mara Rossi (2 h late)',
      'Overdue hiker: Mara Rossi (3 h late)',
      'Overdue hiker: Mara Rossi (4 h late)',
      'Overdue hiker: Mara Rossi (5 h late)',
      'Last alert: Mara Rossi (6 h late)',
    ]);
  });

  it('says in the email at 6 hours that it is the last alert', async () => {
    const { mailer, runAt } = setup();

    await runAt('23:00');
    expect(mailer.send.mock.calls[0][0].text.endsWith('This is the last alert for this hike.')).toBe(true);
  });

  it('raises only the alert of the hours reached now after the server was down (#52)', async () => {
    const { state, subjects, runAt } = setup();

    await expect(runAt('21:30')).resolves.toEqual({ overdueRaised: 1, returnedRaised: 0, emailsSent: 1 });
    expect(state.alerts.map((a) => a.hoursLate)).toEqual([4]);
    expect(subjects()).toEqual(['Overdue hiker: Mara Rossi (4 h late)']);
  });

  it('raises the last alert once for a hike found days later', async () => {
    const { state, subjects, runAt } = setup();

    await expect(runAt('09:00', '2090-07-20')).resolves.toEqual({ overdueRaised: 1, returnedRaised: 0, emailsSent: 1 });
    expect(state.alerts.map((a) => a.hoursLate)).toEqual([6]);
    expect(subjects()).toEqual(['Last alert: Mara Rossi (6 h late)']);
  });

  it('sends one email for each overdue hike, to all the wardens in one message', async () => {
    const other = hikeRow({
      id: 9, hikerId: 8, firstName: 'Luca', lastName: 'Neri', start: 'Pian del Re', returnAt: local('16:00'),
    });
    const { mailer, subjects, runAt } = setup({
      hikeRows: [hikeRow(), other],
      wardens: [warden, { firstName: 'Anna', lastName: 'Bassi', email: 'anna.bassi@quota.example' }],
    });

    await expect(runAt('19:00')).resolves.toEqual({ overdueRaised: 2, returnedRaised: 0, emailsSent: 2 });
    expect(subjects()).toEqual(['Overdue hiker: Mara Rossi (2 h late)', 'Overdue hiker: Luca Neri (3 h late)']);
    for (const [email] of mailer.send.mock.calls) expect(email.to).toBe('warden@quota.example, anna.bassi@quota.example');
    expect(mailer.send.mock.calls[1][0].text).toContain('Starting point: Pian del Re\nHike destination');
  });

  it('skips a candidate that has not reached an alert', async () => {
    const { hikes, hikeAlerts, runAt } = setup();
    hikes.findStartedUnfinished.mockResolvedValueOnce([hikeRow({ returnAt: local('18:00') })]);

    await expect(runAt('19:00')).resolves.toEqual({ overdueRaised: 0, returnedRaised: 0, emailsSent: 0 });
    expect(hikeAlerts.insertOverdue).not.toHaveBeenCalled();
  });

  it('gives the dao the hike, the hours late and now', async () => {
    const { hikeAlerts, runAt } = setup();

    await runAt('20:15');
    expect(hikeAlerts.insertOverdue).toHaveBeenCalledWith({ hikeId: 4, hoursLate: 3, createdAt: local('20:15') });
  });

  it('does not count an alert that the dao did not raise (the hike was ended meanwhile)', async () => {
    const { hikeAlerts, mailer, runAt } = setup();
    hikeAlerts.insertOverdue.mockResolvedValueOnce(false);

    await expect(runAt('19:00')).resolves.toEqual({ overdueRaised: 0, returnedRaised: 0, emailsSent: 0 });
    expect(mailer.send).not.toHaveBeenCalled();
  });
});

describe('checkOverdueHikes: the hiker returned (#69)', () => {
  it('raises "hiker returned" for a hike ended after its alerts, and emails the warden once', async () => {
    const { state, mailer, runAt, finishAt } = setup();
    await runAt('19:00');
    finishAt('19:20');

    await expect(runAt('19:21')).resolves.toEqual({ overdueRaised: 0, returnedRaised: 1, emailsSent: 1 });
    expect(state.alerts[1]).toEqual({
      id: 2, hikeId: 4, kind: 'RETURNED', hoursLate: null, createdAt: local('19:21'), emailedAt: local('19:21'),
    });
    const [email] = mailer.send.mock.calls[1];
    expect(email.to).toBe('warden@quota.example');
    expect(email.subject).toBe('Hiker returned: Mara Rossi');
    expect(email.text).toContain('Expected return: 17 July 2090, 17:00\nBack on: 17 July 2090, 19:20');

    await expect(runAt('19:22')).resolves.toEqual({ overdueRaised: 0, returnedRaised: 0, emailsSent: 0 });
    await expect(runAt('20:00')).resolves.toEqual({ overdueRaised: 0, returnedRaised: 0, emailsSent: 0 });
    expect(mailer.send).toHaveBeenCalledTimes(2);
  });

  it('does nothing for a hike ended before it was overdue', async () => {
    const { state, users, mailer, runAt, finishAt } = setup();
    finishAt('18:30');

    await expect(runAt('19:00')).resolves.toEqual({ overdueRaised: 0, returnedRaised: 0, emailsSent: 0 });
    expect(state.alerts).toEqual([]);
    expect(users.findWardens).not.toHaveBeenCalled();
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it('tells the warden nothing about a hiker they never heard was late, and closes the alerts', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { state, mailer, runAt, finishAt } = setup();
    mailer.send.mockRejectedValueOnce(new Error('SMTP down'));
    await runAt('19:00'); // the overdue email fails
    finishAt('19:10');

    await expect(runAt('19:11')).resolves.toEqual({ overdueRaised: 0, returnedRaised: 1, emailsSent: 0 });
    expect(mailer.send).toHaveBeenCalledTimes(1);
    expect(state.alerts.map((a) => [a.kind, a.emailedAt])).toEqual([['OVERDUE', local('19:11')], ['RETURNED', local('19:11')]]);
  });

  it('does not send an out-of-date overdue email of a hike ended without its "hiker returned" alert yet', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { state, hikeAlerts, mailer, runAt, finishAt } = setup();
    mailer.send.mockRejectedValueOnce(new Error('SMTP down'));
    await runAt('19:00'); // the overdue email fails
    finishAt('19:10');
    hikeAlerts.insertReturned.mockResolvedValueOnce(false); // the hike was ended while the check ran

    await expect(runAt('19:11')).resolves.toEqual({ overdueRaised: 0, returnedRaised: 0, emailsSent: 0 });
    expect(mailer.send).toHaveBeenCalledTimes(1);
    expect(hikeAlerts.markEmailed).not.toHaveBeenCalled();
    expect(state.alerts[0].emailedAt).toBeNull();

    // the next check raises "hiker returned" and decides: the warden never heard of it, so no email
    await expect(runAt('19:12')).resolves.toEqual({ overdueRaised: 0, returnedRaised: 1, emailsSent: 0 });
    expect(state.alerts.map((a) => a.emailedAt)).toEqual([local('19:12'), local('19:12')]);
  });
});

describe('checkOverdueHikes: the emails that are not sent', () => {
  it('keeps a failed email to send, logs it, and sends only the newest alert at the next check', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { state, mailer, subjects, runAt } = setup();
    mailer.send.mockRejectedValueOnce(new Error('SMTP down'));

    await expect(runAt('19:00')).resolves.toEqual({ overdueRaised: 1, returnedRaised: 0, emailsSent: 0 });
    expect(state.alerts[0].emailedAt).toBeNull();
    expect(error).toHaveBeenCalledWith('The email about the alert of hike 4 was not sent:', expect.any(Error));

    await expect(runAt('20:00')).resolves.toEqual({ overdueRaised: 1, returnedRaised: 0, emailsSent: 1 });
    expect(subjects()).toEqual(['Overdue hiker: Mara Rossi (2 h late)', 'Overdue hiker: Mara Rossi (3 h late)']);
    expect(state.alerts.map((a) => a.emailedAt)).toEqual([local('20:00'), local('20:00')]);
  });

  it('sends the email of a hike when the one of another hike fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const other = hikeRow({ id: 9, firstName: 'Luca', lastName: 'Neri' });
    const { state, mailer, runAt } = setup({ hikeRows: [hikeRow(), other] });
    mailer.send.mockRejectedValueOnce(new Error('SMTP down'));

    await expect(runAt('19:00')).resolves.toEqual({ overdueRaised: 2, returnedRaised: 0, emailsSent: 1 });
    expect(state.alerts.map((a) => [a.hikeId, a.emailedAt])).toEqual([[4, null], [9, local('19:00')]]);
  });

  it('writes to nobody when the hut has no warden, and sends the alert as soon as there is one', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { state, wardenList, mailer, runAt } = setup({ wardens: [] });

    await expect(runAt('19:00')).resolves.toEqual({ overdueRaised: 1, returnedRaised: 0, emailsSent: 0 });
    expect(mailer.send).not.toHaveBeenCalled();
    expect(state.alerts[0].emailedAt).toBeNull();
    expect(error).toHaveBeenCalledWith('The alert of hike 4 was not emailed: the hut has no warden.');

    wardenList.push(warden);
    await expect(runAt('19:05')).resolves.toEqual({ overdueRaised: 0, returnedRaised: 0, emailsSent: 1 });
    expect(mailer.send.mock.calls[0][0].to).toBe('warden@quota.example');
    expect(state.alerts[0].emailedAt).toEqual(local('19:05'));
  });

  it('fails when the dao fails, so the scheduler reports it', async () => {
    const { hikes, runAt } = setup();
    hikes.findStartedUnfinished.mockRejectedValueOnce(new Error('database down'));

    await expect(runAt('19:00')).rejects.toThrow('database down');
  });
});
