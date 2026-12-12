import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app.js';
import { clock } from '../../src/clock.js';
import { config } from '../../src/config.js';
import { close, get, run } from '../../src/dao/db.js';
import * as users from '../../src/dao/users.js';
import { hash } from '../../src/passwordHasher.js';

// GET /api/staff/hikes/active (MH-21). The server uses the real clock, so the hikes are placed around
// the real now (a hiker cannot register a hike that already started, so they are inserted directly).
// Other tests may have active hikes too: the assertions only look at the hikes made here.
const PASSWORD = 'password123';
const EMAIL_PATTERN = 'mh21-api-%@example.com';
const HOUR = 60 * 60 * 1000;

const clean = async () => {
  await run('DELETE FROM hike WHERE hiker_id IN (SELECT id FROM app_user WHERE email LIKE $1)', [EMAIL_PATTERN]);
  await run('DELETE FROM app_user WHERE email LIKE $1', [EMAIL_PATTERN]);
};

const login = async (role, suffix = role.toLowerCase()) => {
  const email = `mh21-api-${suffix}@example.com`;
  const { id } = await users.insert({
    firstName: 'Anna', lastName: 'Rossi', email, phone: null, role, passwordHash: await hash(PASSWORD),
  });
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password: PASSWORD }).expect(200);
  return { agent, id };
};

const newHike = async (hikerId, destination, departureAt, returnAt) => (await get(
  `INSERT INTO hike (hiker_id, destination, route, departure_at, return_at)
   VALUES ($1, $2, 'Via the lake', $3, $4) RETURNING id`,
  [hikerId, destination, departureAt, returnAt],
)).id;

const toLocal = (instant) => clock.localDateTime(instant.getTime(), config.hutTimeZone);

beforeEach(clean);
afterAll(async () => {
  await clean();
  await close();
});

describe('MH-21 active hikes API', () => {
  it.each(['EMPLOYEE', 'WARDEN'])('shows the %s the hikes in progress with the hiker name', async (role) => {
    const { id: hikerId } = await login('HIKER');
    const { agent } = await login(role);
    const now = Date.now();
    const departureAt = new Date(now - 2 * HOUR);
    const returnAt = new Date(now + 2 * HOUR);
    const active = await newHike(hikerId, 'Passo Alpe Lunga', departureAt, returnAt);
    const future = await newHike(hikerId, 'Not started', new Date(now + 3 * HOUR), new Date(now + 5 * HOUR));

    const response = await agent.get('/api/staff/hikes/active').expect(200);
    const ours = response.body.filter(({ id }) => [active, future].includes(id));

    expect(ours).toEqual([{
      id: active,
      start: null,
      destination: 'Passo Alpe Lunga',
      route: 'Via the lake',
      passagePoints: [],
      departureAt: toLocal(departureAt),
      returnAt: toLocal(returnAt),
      partySize: null,
      partyMembers: [],
      hiker: { id: hikerId, firstName: 'Anna', lastName: 'Rossi', phone: null },
      state: 'ON_TIME',
      minutesLate: 0,
    }]);
  });

  it('keeps an overdue hike on the list, before the ones that return later', async () => {
    const { id: hikerId } = await login('HIKER');
    const { id: otherId } = await login('HIKER', 'other');
    const { agent } = await login('EMPLOYEE');
    const now = Date.now();
    const later = await newHike(hikerId, 'Later', new Date(now - HOUR), new Date(now + HOUR));
    const overdue = await newHike(otherId, 'Overdue', new Date(now - 5 * HOUR), new Date(now - 2 * HOUR));

    const response = await agent.get('/api/staff/hikes/active').expect(200);
    expect(response.body.filter(({ id }) => [later, overdue].includes(id)).map(({ id }) => id))
      .toEqual([overdue, later]);
  });

  it('refuses a hiker (403) and a visitor (401)', async () => {
    const { agent } = await login('HIKER');

    await agent.get('/api/staff/hikes/active').expect(403);
    await request(app).get('/api/staff/hikes/active').expect(401);
  });
});
