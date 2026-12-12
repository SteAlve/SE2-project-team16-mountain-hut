import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { close, get, run } from '../../src/dao/db.js';
import * as hikes from '../../src/dao/hikes.js';

// The active hikes of all hikers (MH-21): started at `now`, whatever their expected return. The times
// are in 2090 and the hikers are "mh21-dao-", so other tests and the seed never get in the way: the
// assertions only look at the hikes made here.
const EMAIL_PATTERN = 'mh21-dao-%@example.com';
const NOW = new Date('2090-07-15T10:00:00Z');

const clean = async () => {
  await run('DELETE FROM hike WHERE hiker_id IN (SELECT id FROM app_user WHERE email LIKE $1)', [EMAIL_PATTERN]);
  await run('DELETE FROM app_user WHERE email LIKE $1', [EMAIL_PATTERN]);
};

const newHiker = async (firstName, lastName) => (await get(
  `INSERT INTO app_user (first_name, last_name, email, role, password_hash)
   VALUES ($1, $2, $3, 'HIKER', 'x') RETURNING id`,
  [firstName, lastName, `mh21-dao-${firstName.toLowerCase()}@example.com`],
)).id;

const newHike = async (hikerId, destination, departureAt, returnAt) => (await get(
  `INSERT INTO hike (hiker_id, destination, route, passage_points, departure_at, return_at)
   VALUES ($1, $2, 'Via the lake', ARRAY['Viso Mozzo'], $3, $4) RETURNING id`,
  [hikerId, destination, new Date(departureAt), new Date(returnAt)],
)).id;

const ours = (rows, ids) => rows.filter((row) => ids.includes(row.id));

beforeEach(clean);
afterAll(async () => {
  await clean();
  await close();
});

describe('hikes dao, active hikes (MH-21)', () => {
  it('returns the started hikes with their hiker, the soonest return first', async () => {
    const anna = await newHiker('Anna', 'Rossi');
    const marco = await newHiker('Marco', 'Bianchi');
    const late = await newHike(anna, 'Lago Chiaretto', '2090-07-15T06:00:00Z', '2090-07-15T18:00:00Z');
    const soon = await newHike(marco, 'Passo Alpe Lunga', '2090-07-15T08:00:00Z', '2090-07-15T12:00:00Z');

    const rows = ours(await hikes.findActive(NOW), [late, soon]);

    expect(rows).toEqual([
      {
        id: soon,
        start: null,
        destination: 'Passo Alpe Lunga',
        route: 'Via the lake',
        passagePoints: ['Viso Mozzo'],
        departureAt: new Date('2090-07-15T08:00:00Z'),
        returnAt: new Date('2090-07-15T12:00:00Z'),
        partySize: null,
        partyMembers: [],
        hikerId: marco,
        firstName: 'Marco',
        lastName: 'Bianchi',
        phone: null,
      },
      expect.objectContaining({ id: late, hikerId: anna, firstName: 'Anna', lastName: 'Rossi' }),
    ]);
  });

  it('includes a hike that departs exactly now, and leaves out one that has not started', async () => {
    const anna = await newHiker('Anna', 'Rossi');
    const now = await newHike(anna, 'Now', '2090-07-15T10:00:00Z', '2090-07-15T12:00:00Z');
    const later = await newHike(anna, 'Later', '2090-07-15T13:00:00Z', '2090-07-15T15:00:00Z');

    expect(ours(await hikes.findActive(NOW), [now, later]).map(({ id }) => id)).toEqual([now]);
  });

  it('keeps a hike past its expected return (it is not finished, MH-22)', async () => {
    const anna = await newHiker('Anna', 'Rossi');
    const overdue = await newHike(anna, 'Overdue', '2090-07-14T08:00:00Z', '2090-07-14T16:00:00Z');

    expect(ours(await hikes.findActive(NOW), [overdue]).map(({ id }) => id)).toEqual([overdue]);
  });

  it('puts the hike with the lower id first when two return at the same time', async () => {
    const anna = await newHiker('Anna', 'Rossi');
    const marco = await newHiker('Marco', 'Bianchi');
    const first = await newHike(marco, 'First', '2090-07-15T08:00:00Z', '2090-07-15T12:00:00Z');
    const second = await newHike(anna, 'Second', '2090-07-15T07:00:00Z', '2090-07-15T12:00:00Z');

    expect(ours(await hikes.findActive(NOW), [first, second]).map(({ id }) => id)).toEqual([first, second]);
  });
});
