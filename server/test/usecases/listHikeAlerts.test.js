// MH-24 Identify overdue hikers: the alerts of the pop-up of the staff (listHikeAlerts), on a fake dao and clock.
import { describe, expect, it, vi } from 'vitest';
import { clock as realClock } from '../../src/clock.js';
import { ForbiddenError } from '../../src/domain/errors.js';
import { makeListHikeAlerts } from '../../src/usecases/listHikeAlerts.js';

const zone = 'Europe/Rome';
const local = (time, date = '2090-07-17') => realClock.at(date, time, zone);
const now = local('23:10');

// As dao/hikeAlerts.js gives them: the latest alert of each open hike, the longest delay first, and the
// "hiker returned" alerts, the newest first.
const overdueRows = [
  {
    alertId: 11, hoursLate: 6, hikeId: 4, destination: 'Passo Alpe Lunga', returnAt: local('17:00'), hikerId: 7, firstName: 'Mara', lastName: 'Rossi',
  },
  {
    alertId: 14, hoursLate: 2, hikeId: 9, destination: 'Lago Chiaretto', returnAt: local('21:00'), hikerId: 8, firstName: 'Luca', lastName: 'Neri',
  },
];
const returnedRows = [
  {
    alertId: 15, hikeId: 6, destination: 'Colle Basso', returnAt: local('18:00'), finishedAt: local('20:40'), hikerId: 5, firstName: 'Anna', lastName: 'Bassi',
  },
];

const make = ({ overdue = overdueRows, returned = returnedRows } = {}) => {
  const hikeAlerts = {
    findOpenOverdue: vi.fn().mockResolvedValue(overdue),
    findReturnedSince: vi.fn().mockResolvedValue(returned),
  };
  const clock = { now: vi.fn(() => now), instant: realClock.instant, localDateTime: realClock.localDateTime };
  return { hikeAlerts, list: makeListHikeAlerts({ hikeAlerts, clock, hutTimeZone: zone }) };
};

describe('listHikeAlerts', () => {
  it.each(['EMPLOYEE', 'WARDEN'])('gives the role %s the overdue hikes and the hikers who came back', async (role) => {
    const { list } = make();

    await expect(list({ user: { id: 1, role } })).resolves.toEqual({
      overdue: [
        {
          alertId: 11,
          hikeId: 4,
          hiker: { id: 7, firstName: 'Mara', lastName: 'Rossi' },
          destination: 'Passo Alpe Lunga',
          returnAt: '2090-07-17T17:00',
          hoursLate: 6,
          isLast: true,
        },
        {
          alertId: 14,
          hikeId: 9,
          hiker: { id: 8, firstName: 'Luca', lastName: 'Neri' },
          destination: 'Lago Chiaretto',
          returnAt: '2090-07-17T21:00',
          hoursLate: 2,
          isLast: false,
        },
      ],
      returned: [
        {
          alertId: 15,
          hikeId: 6,
          hiker: { id: 5, firstName: 'Anna', lastName: 'Bassi' },
          destination: 'Colle Basso',
          returnAt: '2090-07-17T18:00',
          finishedAt: '2090-07-17T20:40',
        },
      ],
    });
  });

  it('asks for the "hiker returned" alerts of the last 6 hours', async () => {
    const { hikeAlerts, list } = make();

    await list({ user: { id: 1, role: 'EMPLOYEE' } });
    expect(hikeAlerts.findOpenOverdue).toHaveBeenCalledTimes(1);
    expect(hikeAlerts.findReturnedSince).toHaveBeenCalledWith(local('17:10'));
  });

  it('writes the times in the local time of the hut, also across midnight', async () => {
    const { list } = make({
      overdue: [{ ...overdueRows[1], returnAt: local('23:30', '2090-07-16'), hoursLate: 5 }],
      returned: [{ ...returnedRows[0], finishedAt: local('00:05') }],
    });

    const alerts = await list({ user: { id: 1, role: 'WARDEN' } });
    expect(alerts.overdue[0].returnAt).toBe('2090-07-16T23:30');
    expect(alerts.returned[0].finishedAt).toBe('2090-07-17T00:05');
  });

  it('gives two empty lists when no hike is overdue', async () => {
    const { list } = make({ overdue: [], returned: [] });

    await expect(list({ user: { id: 1, role: 'EMPLOYEE' } })).resolves.toEqual({ overdue: [], returned: [] });
  });

  it('answers 403 to a hiker without reading the alerts', async () => {
    const { hikeAlerts, list } = make();

    await expect(list({ user: { id: 7, role: 'HIKER' } })).rejects.toThrow(ForbiddenError);
    expect(hikeAlerts.findOpenOverdue).not.toHaveBeenCalled();
    expect(hikeAlerts.findReturnedSince).not.toHaveBeenCalled();
  });
});
