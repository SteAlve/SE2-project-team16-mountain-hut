// MH-22 Confirm safe arrival: the use case finishHike on an in-memory dao and a fake clock.
import { describe, expect, it, vi } from 'vitest';
import { clock as realClock } from '../../src/clock.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../src/domain/errors.js';
import { makeFinishHike } from '../../src/usecases/finishHike.js';

const zone = 'Europe/Rome';
const hiker = { id: 7, role: 'HIKER' };

// Departure 07:30 and return 17:00 on 17 Jul 2090, local time of the hut.
const departureAt = realClock.at('2090-07-17', '07:30', zone);
const returnAt = realClock.at('2090-07-17', '17:00', zone);
const row = (fields = {}) => ({
  id: 4, start: null, destination: 'Passo Alpe Lunga', route: 'Ridge path', passagePoints: [], departureAt, returnAt, finishedAt: null, ...fields,
});

// A clock at a local time of the hut, with seconds: 'HH:MM:SS' on 17 Jul 2090.
const clockAt = (time) => ({
  now: () => realClock.at('2090-07-17', time, zone),
  startOfMinute: realClock.startOfMinute,
  localDateTime: realClock.localDateTime,
});

// The dao: finish() saves the moment when the hike is the hiker's and not finished yet, as the UPDATE does.
function setup(rows = [row()]) {
  const stored = rows.map((r) => ({ hikerId: hiker.id, ...r }));
  const hikes = {
    finish: vi.fn(async ({ hikeId, hikerId, finishedAt }) => {
      const hike = stored.find((h) => h.id === hikeId && h.hikerId === hikerId && h.finishedAt === null);
      if (hike === undefined) return null;
      hike.finishedAt = finishedAt;
      return { ...hike };
    }),
    findOfHiker: vi.fn(async ({ hikeId, hikerId }) => {
      const hike = stored.find((h) => h.id === hikeId && h.hikerId === hikerId);
      return hike === undefined ? null : { ...hike };
    }),
  };
  return { hikes, stored };
}

const finish = (hikes, time, { user = hiker, hikeId = 4 } = {}) => makeFinishHike({ hikes, clock: clockAt(time), hutTimeZone: zone })({ user, hikeId });

describe('finishHike', () => {
  it('completes a hike finished after its departure ("I\'m back safely")', async () => {
    const { hikes } = setup();
    await expect(finish(hikes, '15:12:40')).resolves.toMatchObject({
      id: 4, status: 'COMPLETED', finishedAt: '2090-07-17T15:12', departureAt: '2090-07-17T07:30', returnAt: '2090-07-17T17:00',
    });
    expect(hikes.findOfHiker).not.toHaveBeenCalled();
  });

  it('cancels a hike finished before its departure ("Cancel hike")', async () => {
    const { hikes } = setup();
    await expect(finish(hikes, '06:00:00')).resolves.toMatchObject({ status: 'CANCELLED', finishedAt: '2090-07-17T06:00' });
  });

  it('completes a hike finished in the minute of its departure: the seconds are dropped', async () => {
    const { hikes } = setup();
    await expect(finish(hikes, '07:30:20')).resolves.toMatchObject({ status: 'COMPLETED', finishedAt: '2090-07-17T07:30' });
  });

  it('cancels a hike finished in the minute before its departure', async () => {
    const { hikes } = setup();
    await expect(finish(hikes, '07:29:59')).resolves.toMatchObject({ status: 'CANCELLED', finishedAt: '2090-07-17T07:29' });
  });

  it('completes a hike finished after its expected return (a late hiker)', async () => {
    const { hikes } = setup();
    await expect(finish(hikes, '19:45:00')).resolves.toMatchObject({ status: 'COMPLETED', finishedAt: '2090-07-17T19:45' });
  });

  it('gives the dao the hike, the hiker and the minute, without seconds', async () => {
    const { hikes } = setup();
    await finish(hikes, '15:12:40');
    expect(hikes.finish).toHaveBeenCalledWith({ hikeId: 4, hikerId: 7, finishedAt: realClock.at('2090-07-17', '15:12', zone) });
  });

  it.each(['EMPLOYEE', 'WARDEN'])('answers 403 to the role %s without reading the hikes', async (role) => {
    const { hikes } = setup();
    await expect(finish(hikes, '15:00:00', { user: { id: 7, role } })).rejects.toThrow(ForbiddenError);
    expect(hikes.finish).not.toHaveBeenCalled();
    expect(hikes.findOfHiker).not.toHaveBeenCalled();
  });

  it('answers 404 for a hike that does not exist', async () => {
    const { hikes } = setup();
    await expect(finish(hikes, '15:00:00', { hikeId: 99 })).rejects.toThrow(NotFoundError);
  });

  it('answers 404 for the hike of another hiker, and does not finish it', async () => {
    const { hikes, stored } = setup([row({ hikerId: 8 })]);
    await expect(finish(hikes, '15:00:00')).rejects.toThrow(NotFoundError);
    expect(stored[0].finishedAt).toBeNull();
  });

  it('answers 409 HIKE_ALREADY_FINISHED for a completed hike, with its details, and keeps the first moment', async () => {
    const { hikes, stored } = setup();
    await finish(hikes, '15:12:00');

    const error = await finish(hikes, '16:00:00').catch((e) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect(error.message).toBe('Your hike to Passo Alpe Lunga is already completed (2090-07-17T15:12)');
    expect(error.code).toBe('HIKE_ALREADY_FINISHED');
    expect(error.details).toEqual({
      hike: {
        destination: 'Passo Alpe Lunga', departureAt: '2090-07-17T07:30', returnAt: '2090-07-17T17:00', status: 'COMPLETED', finishedAt: '2090-07-17T15:12',
      },
    });
    expect(stored[0].finishedAt).toEqual(realClock.at('2090-07-17', '15:12', zone));
  });

  it('answers 409 for a cancelled hike, saying it is cancelled', async () => {
    const { hikes } = setup([row({ finishedAt: realClock.at('2090-07-17', '06:00', zone) })]);
    const error = await finish(hikes, '15:00:00').catch((e) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect(error.message).toBe('Your hike to Passo Alpe Lunga is already cancelled (2090-07-17T06:00)');
    expect(error.details.hike.status).toBe('CANCELLED');
  });
});
