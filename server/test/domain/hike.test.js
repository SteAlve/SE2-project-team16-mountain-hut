import { describe, expect, it } from 'vitest';
import { describeActiveHike, describeHike, splitLocalDateTime } from '../../src/domain/hike.js';

describe('hike domain helpers', () => {
  it('splits a local date and time', () => {
    expect(splitLocalDateTime('2090-07-18T07:30')).toEqual({ date: '2090-07-18', time: '07:30' });
  });

  it('describes a stored hike using the supplied local-time converter', () => {
    const departureAt = new Date('2090-07-18T05:30:00.000Z');
    const returnAt = new Date('2090-07-18T15:00:00.000Z');
    const hike = {
      id: 12,
      start: null,
      destination: 'Passo Alpe Lunga',
      route: 'Via the lake',
      passagePoints: ['Viso Mozzo'],
      departureAt,
      returnAt,
    };

    expect(describeHike(hike, (instant) => instant.toISOString())).toEqual({
      id: 12,
      start: null,
      destination: 'Passo Alpe Lunga',
      route: 'Via the lake',
      passagePoints: ['Viso Mozzo'],
      departureAt: departureAt.toISOString(),
      returnAt: returnAt.toISOString(),
      partySize: null,
      partyMembers: [],
    });
  });

  it('describes an active hike with its hiker, without the raw hiker columns (MH-21)', () => {
    const hike = {
      id: 12,
      start: null,
      destination: 'Passo Alpe Lunga',
      route: 'Via the lake',
      passagePoints: [],
      departureAt: new Date('2090-07-18T05:30:00.000Z'),
      returnAt: new Date('2090-07-18T15:00:00.000Z'),
      hikerId: 7,
      firstName: 'Anna',
      lastName: 'Rossi',
    };

    const now = new Date('2090-07-18T14:00:00.000Z');

    const active = describeActiveHike(hike, (instant) => instant.toISOString(), now);
    expect(active).toMatchObject({
      id: 12,
      departureAt: '2090-07-18T05:30:00.000Z',
      state: 'ON_TIME',
      minutesLate: 0,
    });
    expect(active.hiker).toEqual({ id: 7, firstName: 'Anna', lastName: 'Rossi', phone: null });
    expect(active).not.toHaveProperty('hikerId');
    expect(active).not.toHaveProperty('firstName');
  });
});
