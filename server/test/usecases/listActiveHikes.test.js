import { describe, expect, it, vi } from 'vitest';
import { ForbiddenError } from '../../src/domain/errors.js';
import { clock as realClock } from '../../src/clock.js';
import { makeListActiveHikes } from '../../src/usecases/listActiveHikes.js';

const zone = 'Europe/Rome';
const now = realClock.at('2090-07-15', '12:00', zone);
const rows = [
  {
    id: 4,
    start: null,
    destination: 'Lago Chiaretto',
    route: 'Via the lake',
    passagePoints: [],
    departureAt: realClock.at('2090-07-15', '08:00', zone),
    returnAt: realClock.at('2090-07-15', '11:00', zone),
    hikerId: 7,
    firstName: 'Anna',
    lastName: 'Rossi',
  },
  {
    id: 2,
    start: 'Rifugio',
    destination: 'Passo Alpe Lunga',
    route: 'Ridge path',
    passagePoints: ['Viso Mozzo'],
    departureAt: realClock.at('2090-07-15', '07:30', zone),
    returnAt: realClock.at('2090-07-15', '17:00', zone),
    hikerId: 9,
    firstName: 'Marco',
    lastName: 'Bianchi',
  },
];

const make = (found = rows) => {
  const hikes = { findActive: vi.fn().mockResolvedValue(found) };
  const clock = { now: vi.fn(() => now), localDateTime: vi.fn(realClock.localDateTime) };
  return { hikes, clock, list: makeListActiveHikes({ hikes, clock, hutTimeZone: zone }) };
};

describe('listActiveHikes', () => {
  it.each(['EMPLOYEE', 'WARDEN'])('lists the active hikes for the role %s, in the order of the DAO', async (role) => {
    const { hikes, list } = make();

    await expect(list({ user: { id: 1, role } })).resolves.toEqual([
      {
        id: 4,
        start: null,
        destination: 'Lago Chiaretto',
        route: 'Via the lake',
        passagePoints: [],
        departureAt: '2090-07-15T08:00',
        returnAt: '2090-07-15T11:00',
        partySize: null,
        partyMembers: [],
        hiker: { id: 7, firstName: 'Anna', lastName: 'Rossi', phone: null },
        state: 'LATE',
        minutesLate: 60,
      },
      {
        id: 2,
        start: 'Rifugio',
        destination: 'Passo Alpe Lunga',
        route: 'Ridge path',
        passagePoints: ['Viso Mozzo'],
        departureAt: '2090-07-15T07:30',
        returnAt: '2090-07-15T17:00',
        partySize: null,
        partyMembers: [],
        hiker: { id: 9, firstName: 'Marco', lastName: 'Bianchi', phone: null },
        state: 'ON_TIME',
        minutesLate: 0,
      },
    ]);
    expect(hikes.findActive).toHaveBeenCalledWith(now);
  });

  it('keeps a hike past its expected return on the list (no finish yet, MH-22)', async () => {
    const { list } = make([rows[0]]);

    const [late] = await list({ user: { id: 1, role: 'EMPLOYEE' } });
    expect(late.returnAt).toBe('2090-07-15T11:00');
  });

  it('returns an empty list when nobody is out', async () => {
    const { list } = make([]);

    await expect(list({ user: { id: 1, role: 'EMPLOYEE' } })).resolves.toEqual([]);
  });

  it('refuses a hiker without querying the DAO', async () => {
    const { hikes, clock, list } = make();

    await expect(list({ user: { id: 7, role: 'HIKER' } })).rejects.toThrow(ForbiddenError);
    expect(hikes.findActive).not.toHaveBeenCalled();
    expect(clock.now).not.toHaveBeenCalled();
  });
});
