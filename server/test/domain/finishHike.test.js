// MH-22 Confirm safe arrival: the status of a hike, the hike of "My hikes", the finish request and the
// minute a hike is finished.
import { describe, expect, it } from 'vitest';
import { clock } from '../../src/clock.js';
import { describeMyHike, HIKE_STATUS, hikeStatus } from '../../src/domain/hike.js';
import { ValidationError } from '../../src/domain/errors.js';
import { parseFinishHike, toMyHikeDto } from '../../src/dto/hikes.js';

const at = (iso) => new Date(iso);
const departureAt = at('2090-07-17T07:30:00Z');
const returnAt = at('2090-07-17T17:00:00Z');

describe('hikeStatus', () => {
  it('is Planned before the departure and In progress from the departure on, the instant included', () => {
    expect(hikeStatus({ departureAt }, at('2090-07-17T07:29:59Z'))).toBe(HIKE_STATUS.PLANNED);
    expect(hikeStatus({ departureAt }, departureAt)).toBe(HIKE_STATUS.IN_PROGRESS);
    expect(hikeStatus({ departureAt, finishedAt: null }, at('2090-07-17T12:00:00Z'))).toBe(HIKE_STATUS.IN_PROGRESS);
  });

  it('stays In progress past the expected return while it is not finished', () => {
    expect(hikeStatus({ departureAt }, at('2090-07-18T09:00:00Z'))).toBe(HIKE_STATUS.IN_PROGRESS);
  });

  it('is Cancelled when finished before the departure', () => {
    const finishedAt = at('2090-07-17T07:29:00Z');
    expect(hikeStatus({ departureAt, finishedAt }, at('2090-07-17T06:00:00Z'))).toBe(HIKE_STATUS.CANCELLED);
  });

  it('is Completed when finished at the departure or after it, also after the expected return', () => {
    expect(hikeStatus({ departureAt, finishedAt: departureAt }, departureAt)).toBe(HIKE_STATUS.COMPLETED);
    expect(hikeStatus({ departureAt, finishedAt: at('2090-07-17T15:12:00Z') }, departureAt)).toBe(HIKE_STATUS.COMPLETED);
    expect(hikeStatus({ departureAt, finishedAt: at('2090-07-17T19:00:00Z') }, departureAt)).toBe(HIKE_STATUS.COMPLETED);
  });

  it('depends on the moment it was finished, not on now', () => {
    const finishedAt = at('2090-07-17T06:00:00Z');
    expect(hikeStatus({ departureAt, finishedAt }, at('2090-07-20T00:00:00Z'))).toBe(HIKE_STATUS.CANCELLED);
  });
});

describe('describeMyHike', () => {
  const hike = {
    id: 4, start: null, destination: 'Passo Alpe Lunga', route: 'Ridge path', passagePoints: ['Colle Basso'], departureAt, returnAt,
  };
  const toLocal = (instant) => instant.toISOString().slice(0, 16);

  it('adds the status and finishedAt null to a hike not finished', () => {
    expect(describeMyHike(hike, toLocal, at('2090-07-16T00:00:00Z'))).toEqual({
      id: 4,
      start: null,
      destination: 'Passo Alpe Lunga',
      route: 'Ridge path',
      passagePoints: ['Colle Basso'],
      partySize: null,
      partyMembers: [],
      departureAt: '2090-07-17T07:30',
      returnAt: '2090-07-17T17:00',
      finishedAt: null,
      status: HIKE_STATUS.PLANNED,
    });
  });

  it('writes the moment it was finished in local time', () => {
    const finished = describeMyHike({ ...hike, finishedAt: at('2090-07-17T15:12:00Z') }, toLocal, at('2090-07-17T15:12:40Z'));
    expect(finished).toMatchObject({ finishedAt: '2090-07-17T15:12', status: HIKE_STATUS.COMPLETED });
  });
});

describe('parseFinishHike', () => {
  it('reads the id of the hike from the path', () => {
    expect(parseFinishHike({ hikeId: '12' }, undefined)).toEqual({ hikeId: 12 });
  });

  it('accepts no body, null or an empty object', () => {
    for (const body of [undefined, null, {}]) expect(parseFinishHike({ hikeId: '3' }, body)).toEqual({ hikeId: 3 });
  });

  it('refuses a body with any field', () => {
    expect(() => parseFinishHike({ hikeId: '3' }, { status: 'COMPLETED' })).toThrow(ValidationError);
  });

  it('refuses a body that is not an object', () => {
    for (const body of [[], 'done', 5]) expect(() => parseFinishHike({ hikeId: '3' }, body)).toThrow(ValidationError);
  });

  it('refuses an id that is not a positive integer', () => {
    for (const hikeId of ['0', '-1', 'abc', '1.5', '', undefined]) {
      expect(() => parseFinishHike({ hikeId }, undefined)).toThrow(ValidationError);
    }
    expect(() => parseFinishHike(undefined, undefined)).toThrow(ValidationError);
  });
});

describe('toMyHikeDto', () => {
  it('sends the hike with its status and finishedAt, and nothing else', () => {
    const hike = {
      id: 4, start: null, destination: 'Lago Chiaretto', route: 'Via the lake', passagePoints: [],
      departureAt: '2090-07-17T07:30', returnAt: '2090-07-17T17:00', finishedAt: '2090-07-17T15:12', status: 'COMPLETED', hikerId: 7,
    };
    expect(toMyHikeDto(hike)).toEqual({
      id: 4,
      start: null,
      destination: 'Lago Chiaretto',
      route: 'Via the lake',
      passagePoints: [],
      partySize: null,
      partyMembers: [],
      departureAt: '2090-07-17T07:30',
      returnAt: '2090-07-17T17:00',
      finishedAt: '2090-07-17T15:12',
      status: 'COMPLETED',
    });
  });
});

describe('clock.startOfMinute', () => {
  it('drops the seconds and the milliseconds', () => {
    expect(clock.startOfMinute(Date.parse('2090-07-17T15:12:40.512Z'))).toEqual(at('2090-07-17T15:12:00Z'));
    expect(clock.startOfMinute(Date.parse('2090-07-17T15:12:00Z'))).toEqual(at('2090-07-17T15:12:00Z'));
    expect(clock.startOfMinute(Date.parse('2090-07-17T15:12:59.999Z'))).toEqual(at('2090-07-17T15:12:00Z'));
  });
});
