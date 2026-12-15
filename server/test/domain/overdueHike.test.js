// MH-24 Identify overdue hikers: how late a hike is, which alert it has reached, which email the warden gets,
// the state of an active hike, the DTOs of the alerts and clock.instant.
import { describe, expect, it } from 'vitest';
import { clock } from '../../src/clock.js';
import { describeActiveHike } from '../../src/domain/hike.js';
import {
  ALERT_KIND,
  alertHours,
  FIRST_ALERT_HOURS,
  HIKE_STATE,
  HOUR_MS,
  isLastAlert,
  LAST_ALERT_HOURS,
  lateness,
  MINUTE_MS,
  overdueSinceMs,
  planAlertEmails,
  RETURNED_ALERT_SHOWN_MS,
  returnedAlertsSinceMs,
} from '../../src/domain/overdueHike.js';
import { toActiveHikeDto, toHikeAlertsDto } from '../../src/dto/hikes.js';

const at = (iso) => new Date(iso);
// Expected back at 17:00 on 17 Jul 2090.
const returnAt = at('2090-07-17T17:00:00Z');

describe('the rules of the alerts', () => {
  it('alerts from 2 to 6 hours past the expected return, and shows a "hiker returned" alert for 6 hours', () => {
    expect(MINUTE_MS).toBe(60_000);
    expect(HOUR_MS).toBe(3_600_000);
    expect(FIRST_ALERT_HOURS).toBe(2);
    expect(LAST_ALERT_HOURS).toBe(6);
    expect(RETURNED_ALERT_SHOWN_MS).toBe(6 * HOUR_MS);
    expect(ALERT_KIND).toEqual({ OVERDUE: 'OVERDUE', RETURNED: 'RETURNED' });
    expect(HIKE_STATE).toEqual({ ON_TIME: 'ON_TIME', LATE: 'LATE', OVERDUE: 'OVERDUE' });
  });
});

describe('lateness', () => {
  it('is On time, 0 minutes late, before the expected return and at it, the instant included', () => {
    expect(lateness(returnAt, at('2090-07-17T09:00:00Z'))).toEqual({ state: HIKE_STATE.ON_TIME, minutesLate: 0 });
    expect(lateness(returnAt, returnAt)).toEqual({ state: HIKE_STATE.ON_TIME, minutesLate: 0 });
  });

  it('is Late, at least 1 minute late, as soon as the expected return has passed', () => {
    expect(lateness(returnAt, at('2090-07-17T17:00:00.001Z'))).toEqual({ state: HIKE_STATE.LATE, minutesLate: 1 });
    expect(lateness(returnAt, at('2090-07-17T17:00:59Z'))).toEqual({ state: HIKE_STATE.LATE, minutesLate: 1 });
  });

  it('counts the whole minutes late', () => {
    expect(lateness(returnAt, at('2090-07-17T17:45:30Z'))).toEqual({ state: HIKE_STATE.LATE, minutesLate: 45 });
    expect(lateness(returnAt, at('2090-07-17T18:59:59.999Z'))).toEqual({ state: HIKE_STATE.LATE, minutesLate: 119 });
  });

  it('is Overdue from 2 hours late, the instant included, and keeps counting after 6 hours', () => {
    expect(lateness(returnAt, at('2090-07-17T19:00:00Z'))).toEqual({ state: HIKE_STATE.OVERDUE, minutesLate: 120 });
    expect(lateness(returnAt, at('2090-07-18T01:30:00Z'))).toEqual({ state: HIKE_STATE.OVERDUE, minutesLate: 510 });
  });
});

describe('alertHours', () => {
  it('is null before the expected return and in the first 2 hours past it', () => {
    expect(alertHours(returnAt, at('2090-07-17T12:00:00Z'))).toBeNull();
    expect(alertHours(returnAt, returnAt)).toBeNull();
    expect(alertHours(returnAt, at('2090-07-17T18:59:59.999Z'))).toBeNull();
  });

  it('is the whole hours late, from 2 to 6', () => {
    expect(alertHours(returnAt, at('2090-07-17T19:00:00Z'))).toBe(2);
    expect(alertHours(returnAt, at('2090-07-17T19:59:59Z'))).toBe(2);
    expect(alertHours(returnAt, at('2090-07-17T20:00:00Z'))).toBe(3);
    expect(alertHours(returnAt, at('2090-07-17T21:30:00Z'))).toBe(4);
    expect(alertHours(returnAt, at('2090-07-17T22:00:00Z'))).toBe(5);
    expect(alertHours(returnAt, at('2090-07-17T23:00:00Z'))).toBe(6);
  });

  it('stays at 6 after the last alert, also days later', () => {
    expect(alertHours(returnAt, at('2090-07-18T00:00:00Z'))).toBe(6);
    expect(alertHours(returnAt, at('2090-07-20T17:00:00Z'))).toBe(6);
  });

  it('gives only the level reached now to a check that comes late (#52)', () => {
    // the server was down from 18:00 to 21:30: one alert at 4 hours, not 2, 3 and 4
    expect(alertHours(returnAt, at('2090-07-17T21:30:00Z'))).toBe(4);
  });
});

describe('isLastAlert', () => {
  it('is true only for the alert at 6 hours', () => {
    expect([2, 3, 4, 5, 6].map(isLastAlert)).toEqual([false, false, false, false, true]);
  });
});

describe('overdueSinceMs and returnedAlertsSinceMs', () => {
  const now = at('2090-07-17T19:00:00Z');

  it('overdueSinceMs is 2 hours before now: a hike expected back by then is overdue', () => {
    expect(overdueSinceMs(now)).toBe(Date.parse('2090-07-17T17:00:00Z'));
  });

  it('returnedAlertsSinceMs is 6 hours before now', () => {
    expect(returnedAlertsSinceMs(now)).toBe(Date.parse('2090-07-17T13:00:00Z'));
  });
});

describe('planAlertEmails', () => {
  const overdue = (id, hikeId, hoursLate, fields = {}) => ({
    id, hikeId, kind: ALERT_KIND.OVERDUE, hoursLate, overdueEmailed: false, finishedAt: null, ...fields,
  });
  const returned = (id, hikeId, fields = {}) => ({
    id, hikeId, kind: ALERT_KIND.RETURNED, hoursLate: null, overdueEmailed: true, finishedAt: at('2090-07-17T19:20:00Z'), ...fields,
  });

  it('has nothing to send when no alert is waiting', () => {
    expect(planAlertEmails([])).toEqual([]);
  });

  it('sends the overdue alert of a hike', () => {
    const alert = overdue(1, 4, 2);
    expect(planAlertEmails([alert])).toEqual([{ hikeId: 4, ids: [1], send: alert }]);
  });

  it('sends only the newest of several overdue alerts of a hike, and deals with all of them', () => {
    const newest = overdue(3, 4, 4);
    expect(planAlertEmails([overdue(1, 4, 2), newest, overdue(2, 4, 3)])).toEqual([{ hikeId: 4, ids: [1, 3, 2], send: newest }]);
  });

  it('sends "hiker returned" when the warden had been told the hiker was late', () => {
    const back = returned(5, 4);
    expect(planAlertEmails([back])).toEqual([{ hikeId: 4, ids: [5], send: back }]);
  });

  it('sends only "hiker returned" when overdue alerts of the hike are still waiting, and deals with them all', () => {
    const back = returned(5, 4);
    const waiting = overdue(3, 4, 3, { overdueEmailed: true, finishedAt: back.finishedAt });
    expect(planAlertEmails([waiting, back])).toEqual([{ hikeId: 4, ids: [3, 5], send: back }]);
  });

  it('sends nothing about a hiker who is back when the warden never heard they were late, and deals with the alerts', () => {
    const finishedAt = at('2090-07-17T19:20:00Z');
    expect(planAlertEmails([
      overdue(1, 4, 2, { finishedAt }),
      returned(2, 4, { overdueEmailed: false, finishedAt }),
    ])).toEqual([{ hikeId: 4, ids: [1, 2], send: null }]);
  });

  it('keeps waiting the overdue alerts of a hike finished that has no "hiker returned" alert yet', () => {
    const finishedAt = at('2090-07-17T19:20:00Z');
    expect(planAlertEmails([overdue(1, 4, 2, { finishedAt }), overdue(2, 4, 3, { finishedAt })]))
      .toEqual([{ hikeId: 4, ids: [], send: null }]);
  });

  it('plans one email for each hike, in the order the hikes come', () => {
    const late = overdue(1, 4, 3);
    const back = returned(2, 9);
    const other = overdue(3, 6, 2);
    expect(planAlertEmails([late, back, other])).toEqual([
      { hikeId: 4, ids: [1], send: late },
      { hikeId: 9, ids: [2], send: back },
      { hikeId: 6, ids: [3], send: other },
    ]);
  });
});

describe('describeActiveHike (MH-21 with the state of MH-24)', () => {
  const hike = {
    id: 12,
    start: null,
    destination: 'Lago Chiaretto',
    route: 'Via the lake',
    passagePoints: [],
    departureAt: at('2090-07-17T08:00:00Z'),
    returnAt,
    partySize: 2,
    partyMembers: [{ firstName: 'Marco', lastName: 'Bianchi', phone: null }],
    hikerId: 7,
    firstName: 'Anna',
    lastName: 'Rossi',
    phone: '+39 333 1234567',
  };
  const toLocal = (instant) => instant.toISOString().slice(0, 16);

  it('adds the state and the minutes late of the hike at now', () => {
    expect(describeActiveHike(hike, toLocal, at('2090-07-17T16:00:00Z'))).toEqual({
      id: 12,
      start: null,
      destination: 'Lago Chiaretto',
      route: 'Via the lake',
      passagePoints: [],
      departureAt: '2090-07-17T08:00',
      returnAt: '2090-07-17T17:00',
      partySize: 2,
      partyMembers: [{ firstName: 'Marco', lastName: 'Bianchi', phone: null }],
      hiker: { id: 7, firstName: 'Anna', lastName: 'Rossi', phone: '+39 333 1234567' },
      state: HIKE_STATE.ON_TIME,
      minutesLate: 0,
    });
  });

  it('is Late past the expected return and Overdue from 2 hours', () => {
    expect(describeActiveHike(hike, toLocal, at('2090-07-17T17:30:00Z'))).toMatchObject({ state: HIKE_STATE.LATE, minutesLate: 30 });
    expect(describeActiveHike(hike, toLocal, at('2090-07-17T20:15:00Z'))).toMatchObject({ state: HIKE_STATE.OVERDUE, minutesLate: 195 });
  });
});

describe('toActiveHikeDto', () => {
  it('sends the state and the minutes late of the hike', () => {
    const dto = toActiveHikeDto({
      id: 12,
      start: null,
      destination: 'Lago Chiaretto',
      route: 'Via the lake',
      passagePoints: [],
      departureAt: '2090-07-17T08:00',
      returnAt: '2090-07-17T17:00',
      partySize: 2,
      partyMembers: [{ firstName: 'Marco', lastName: 'Bianchi', phone: '+39 333 7654321' }],
      hiker: { id: 7, firstName: 'Anna', lastName: 'Rossi', email: 'anna@example.com', phone: '+39 333 1234567' },
      state: 'OVERDUE',
      minutesLate: 195,
    });
    expect(dto).toEqual({
      id: 12,
      start: null,
      destination: 'Lago Chiaretto',
      route: 'Via the lake',
      passagePoints: [],
      departureAt: '2090-07-17T08:00',
      returnAt: '2090-07-17T17:00',
      partySize: 2,
      partyMembers: [{ firstName: 'Marco', lastName: 'Bianchi', phone: '+39 333 7654321' }],
      hiker: { id: 7, firstName: 'Anna', lastName: 'Rossi', phone: '+39 333 1234567' },
      state: 'OVERDUE',
      minutesLate: 195,
    });
  });
});

describe('toHikeAlertsDto', () => {
  const hiker = { id: 7, firstName: 'Anna', lastName: 'Rossi' };

  it('sends the overdue hikes and the hikers who came back, with only the id and the name of the hiker', () => {
    const dto = toHikeAlertsDto({
      overdue: [{
        alertId: 3,
        hikeId: 4,
        hiker: { ...hiker, email: 'anna@example.com', role: 'HIKER' },
        destination: 'Lago Chiaretto',
        returnAt: '2090-07-17T17:00',
        hoursLate: 6,
        isLast: true,
        createdAt: '2090-07-17T23:00',
      }],
      returned: [{
        alertId: 9,
        hikeId: 5,
        hiker: { ...hiker, phone: '+39 333' },
        destination: 'Passo Alpe Lunga',
        returnAt: '2090-07-17T16:00',
        finishedAt: '2090-07-17T18:40',
        emailedAt: '2090-07-17T18:41',
      }],
    });
    expect(dto).toEqual({
      overdue: [{
        alertId: 3, hikeId: 4, hiker, destination: 'Lago Chiaretto', returnAt: '2090-07-17T17:00', hoursLate: 6, isLast: true,
      }],
      returned: [{
        alertId: 9, hikeId: 5, hiker, destination: 'Passo Alpe Lunga', returnAt: '2090-07-17T16:00', finishedAt: '2090-07-17T18:40',
      }],
    });
  });

  it('sends two empty lists when there is no alert', () => {
    expect(toHikeAlertsDto({ overdue: [], returned: [] })).toEqual({ overdue: [], returned: [] });
  });
});

describe('clock.instant', () => {
  it('is the instant of a number of milliseconds', () => {
    const instant = clock.instant(Date.parse('2090-07-17T17:00:00Z'));
    expect(instant).toBeInstanceOf(Date);
    expect(instant).toEqual(at('2090-07-17T17:00:00Z'));
  });
});
