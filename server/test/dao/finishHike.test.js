import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { close, get, run } from '../../src/dao/db.js';
import * as hikes from '../../src/dao/hikes.js';

// The hikes dao for MH-22 Confirm safe arrival: finish() saves the moment once, findOfHiker() reads it back,
// and a finished hike no longer takes the time that is left (constraint hike_no_overlap, migration 008:
// insert() answers null when a hike is in the way).
// The times are in 2090 and the hikers are "mh22-dao-", so other tests and the seed never get in the way.
const EMAIL_PATTERN = 'mh22-dao-%@example.com';

const clean = async () => {
  await run('DELETE FROM hike WHERE hiker_id IN (SELECT id FROM app_user WHERE email LIKE $1)', [EMAIL_PATTERN]);
  await run('DELETE FROM app_user WHERE email LIKE $1', [EMAIL_PATTERN]);
};

const newHiker = async (name) => (await get(
  `INSERT INTO app_user (first_name, last_name, email, role, password_hash)
   VALUES ($1, 'Rossi', $2, 'HIKER', 'x') RETURNING id`,
  [name, `mh22-dao-${name.toLowerCase()}@example.com`],
)).id;

const at = (iso) => new Date(iso);
const hikeOf = (hikerId, departureAt, returnAt, destination = 'Passo Alpe Lunga') => hikes.insert({
  hikerId, start: null, destination, route: 'Ridge path', passagePoints: [], departureAt: at(departureAt), returnAt: at(returnAt),
});

beforeEach(clean);
afterAll(async () => {
  await clean();
  await close();
});

describe('hikes dao, finishing a hike (MH-22)', () => {
  it('saves the moment once and returns the hike; a second finish returns null and keeps the first', async () => {
    const mara = await newHiker('Mara');
    const hike = await hikeOf(mara, '2090-07-18T05:30:00Z', '2090-07-18T15:00:00Z');

    const finished = await hikes.finish({ hikeId: hike.id, hikerId: mara, finishedAt: at('2090-07-18T13:12:00Z') });
    expect(finished).toMatchObject({ id: hike.id, finishedAt: at('2090-07-18T13:12:00Z') });

    expect(await hikes.finish({ hikeId: hike.id, hikerId: mara, finishedAt: at('2090-07-18T14:00:00Z') })).toBeNull();
    expect(await hikes.findOfHiker({ hikeId: hike.id, hikerId: mara })).toMatchObject({ finishedAt: at('2090-07-18T13:12:00Z') });
  });

  it('does not finish the hike of another hiker, nor a hike that does not exist', async () => {
    const mara = await newHiker('Mara');
    const luca = await newHiker('Luca');
    const hike = await hikeOf(mara, '2090-07-18T05:30:00Z', '2090-07-18T15:00:00Z');
    const finishedAt = at('2090-07-18T13:12:00Z');

    expect(await hikes.finish({ hikeId: hike.id, hikerId: luca, finishedAt })).toBeNull();
    expect(await hikes.findOfHiker({ hikeId: hike.id, hikerId: luca })).toBeNull();
    expect(await hikes.finish({ hikeId: 999999999, hikerId: mara, finishedAt })).toBeNull();
    expect(await hikes.findOfHiker({ hikeId: hike.id, hikerId: mara })).toMatchObject({ finishedAt: null });
  });

  it('frees the whole time of a hike cancelled before its departure', async () => {
    const mara = await newHiker('Mara');
    const hike = await hikeOf(mara, '2090-07-18T05:30:00Z', '2090-07-18T15:00:00Z');
    await hikes.finish({ hikeId: hike.id, hikerId: mara, finishedAt: at('2090-07-17T20:00:00Z') });

    await expect(hikeOf(mara, '2090-07-18T05:30:00Z', '2090-07-18T15:00:00Z', 'New plan')).resolves.toMatchObject({ id: expect.any(Number) });
  });

  it('frees the time left after a hike finished early, but not the time before', async () => {
    const mara = await newHiker('Mara');
    const hike = await hikeOf(mara, '2090-07-18T05:30:00Z', '2090-07-18T15:00:00Z');
    await hikes.finish({ hikeId: hike.id, hikerId: mara, finishedAt: at('2090-07-18T11:00:00Z') });

    await expect(hikeOf(mara, '2090-07-18T10:00:00Z', '2090-07-18T12:00:00Z', 'Too early')).resolves.toBeNull();
    await expect(hikeOf(mara, '2090-07-18T11:00:00Z', '2090-07-18T14:00:00Z', 'Afternoon')).resolves.toMatchObject({ id: expect.any(Number) });
  });

  it('keeps the whole time of a hike that is not finished', async () => {
    const mara = await newHiker('Mara');
    await hikeOf(mara, '2090-07-18T05:30:00Z', '2090-07-18T15:00:00Z');

    await expect(hikeOf(mara, '2090-07-18T14:00:00Z', '2090-07-18T16:00:00Z', 'Overlapping')).resolves.toBeNull();
  });
});
