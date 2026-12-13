import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app.js';
import { clock } from '../../src/clock.js';
import { config } from '../../src/config.js';
import { close, get, run } from '../../src/dao/db.js';
import * as users from '../../src/dao/users.js';
import { hash } from '../../src/passwordHasher.js';

// POST /api/hikes/:hikeId/finish (MH-22 Confirm safe arrival), through the whole server and the test database.
// The server uses the real clock, so a hike in progress is inserted directly with a departure in the past
// (a hiker cannot register one), and a planned hike is in 2090.
const PASSWORD = 'password123';
const EMAIL_PATTERN = 'mh22-api-%@example.com';
const HOUR = 60 * 60 * 1000;

const clean = async () => {
  await run('DELETE FROM hike WHERE hiker_id IN (SELECT id FROM app_user WHERE email LIKE $1)', [EMAIL_PATTERN]);
  await run('DELETE FROM app_user WHERE email LIKE $1', [EMAIL_PATTERN]);
};

const login = async (role, suffix = role.toLowerCase()) => {
  const email = `mh22-api-${suffix}@example.com`;
  const { id } = await users.insert({
    firstName: 'Mara', lastName: 'Rossi', email, phone: null, role, passwordHash: await hash(PASSWORD),
  });
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password: PASSWORD }).expect(200);
  return { agent, id };
};

const inProgressHike = async (hikerId, destination = 'Passo Alpe Lunga') => {
  const departureAt = new Date(Date.now() - 2 * HOUR);
  const returnAt = new Date(Date.now() + 2 * HOUR);
  const { id } = await get(
    `INSERT INTO hike (hiker_id, destination, route, departure_at, return_at)
     VALUES ($1, $2, 'Ridge path', $3, $4) RETURNING id`,
    [hikerId, destination, departureAt, returnAt],
  );
  return { id, departureAt, returnAt };
};

const planned = {
  destination: 'Lago Chiaretto',
  route: 'Via the lake',
  departureAt: '2090-07-18T07:30',
  returnAt: '2090-07-18T17:00',
};

const toLocal = (instant) => clock.localDateTime(instant.getTime(), config.hutTimeZone);
const finishedAtOf = async (hikeId) => (await get('SELECT finished_at AS "finishedAt" FROM hike WHERE id = $1', [hikeId])).finishedAt;

beforeEach(clean);
afterAll(async () => {
  await clean();
  await close();
});

describe('MH-22 finish a hike API', () => {
  it('completes a hike in progress at the current minute, and My hikes shows it completed', async () => {
    const { agent, id: hikerId } = await login('HIKER');
    const hike = await inProgressHike(hikerId);

    const before = toLocal(new Date());
    const response = await agent.post(`/api/hikes/${hike.id}/finish`).expect(200);
    const after = toLocal(new Date());

    expect(response.body).toEqual({
      id: hike.id,
      start: null,
      destination: 'Passo Alpe Lunga',
      route: 'Ridge path',
      passagePoints: [],
      partySize: null,
      partyMembers: [],
      departureAt: toLocal(hike.departureAt),
      returnAt: toLocal(hike.returnAt),
      finishedAt: expect.any(String),
      status: 'COMPLETED',
    });
    expect([before, after]).toContain(response.body.finishedAt);
    expect((await finishedAtOf(hike.id)).getTime() % 60000).toBe(0);
    expect((await agent.get('/api/hikes').expect(200)).body).toEqual([response.body]);
  });

  it('takes the finished hike off the active hikes of the staff', async () => {
    const { agent, id: hikerId } = await login('HIKER');
    const { agent: staff } = await login('EMPLOYEE');
    const hike = await inProgressHike(hikerId);
    const activeIds = async () => (await staff.get('/api/staff/hikes/active').expect(200)).body.map(({ id }) => id);

    expect(await activeIds()).toContain(hike.id);
    await agent.post(`/api/hikes/${hike.id}/finish`).expect(200);
    expect(await activeIds()).not.toContain(hike.id);
  });

  it('cancels a planned hike, and frees its time for a new hike', async () => {
    const { agent } = await login('HIKER');
    const saved = await agent.post('/api/hikes').send(planned).expect(201);

    const response = await agent.post(`/api/hikes/${saved.body.id}/finish`).send({}).expect(200);
    expect(response.body).toMatchObject({ id: saved.body.id, status: 'CANCELLED', finishedAt: expect.any(String) });

    await agent.post('/api/hikes').send({ ...planned, destination: 'New plan' }).expect(201);
  });

  it('answers 409 HIKE_ALREADY_FINISHED the second time and keeps the first moment', async () => {
    const { agent } = await login('HIKER');
    const saved = await agent.post('/api/hikes').send(planned).expect(201);
    const first = await agent.post(`/api/hikes/${saved.body.id}/finish`).expect(200);
    const stored = await finishedAtOf(saved.body.id);

    const second = await agent.post(`/api/hikes/${saved.body.id}/finish`).expect(409);
    expect(second.body).toMatchObject({
      error: 'ConflictError',
      code: 'HIKE_ALREADY_FINISHED',
      details: {
        hike: {
          destination: planned.destination,
          departureAt: planned.departureAt,
          returnAt: planned.returnAt,
          status: 'CANCELLED',
          finishedAt: first.body.finishedAt,
        },
      },
    });
    expect(await finishedAtOf(saved.body.id)).toEqual(stored);
  });

  it('lets only one of two requests at the same time finish the hike', async () => {
    const { agent, id: hikerId } = await login('HIKER');
    const hike = await inProgressHike(hikerId);

    const blocker = new pg.Client({ connectionString: config.databaseUrl });
    let requests = [];
    await blocker.connect();
    try {
      // Another transaction holds the row: both UPDATEs must wait for it, so they really run at the same time.
      await blocker.query('BEGIN');
      await blocker.query('SELECT id FROM hike WHERE id = $1 FOR UPDATE', [hike.id]);
      requests = [1, 2].map(() => agent.post(`/api/hikes/${hike.id}/finish`).then((response) => response));
      let waiting = 0;
      for (let attempt = 0; attempt < 2000 && waiting !== 2; attempt += 1) {
        ({ count: waiting } = await get(`
          SELECT COUNT(*)::INTEGER AS count FROM pg_stat_activity
          WHERE datname = current_database() AND pid <> pg_backend_pid()
            AND cardinality(pg_blocking_pids(pid)) > 0
            AND pid IN (
              SELECT pid FROM pg_locks
              WHERE relation = 'hike'::REGCLASS AND mode = 'RowExclusiveLock' AND granted
            )
        `));
      }
      expect(waiting, 'Both finish UPDATEs must be waiting on the row lock').toBe(2);
    } finally {
      await blocker.query('ROLLBACK');
      await blocker.end();
      await Promise.allSettled(requests);
    }

    const statuses = (await Promise.all(requests)).map(({ status }) => status).sort();
    expect(statuses).toEqual([200, 409]);
  });

  it('answers 404 for the hike of another hiker and leaves it open', async () => {
    const { id: ownerId } = await login('HIKER', 'owner');
    const { agent: other } = await login('HIKER', 'other');
    const hike = await inProgressHike(ownerId);

    await other.post(`/api/hikes/${hike.id}/finish`).expect(404);
    expect(await finishedAtOf(hike.id)).toBeNull();
  });

  it('answers 404 for a hike that does not exist', async () => {
    const { agent } = await login('HIKER');
    await agent.post('/api/hikes/999999999/finish').expect(404);
  });

  it('answers 400 for a bad id or a body with fields, and finishes nothing', async () => {
    const { agent, id: hikerId } = await login('HIKER');
    const hike = await inProgressHike(hikerId);

    await agent.post('/api/hikes/abc/finish').expect(400);
    await agent.post('/api/hikes/0/finish').expect(400);
    await agent.post(`/api/hikes/${hike.id}/finish`).send({ status: 'COMPLETED' }).expect(400);
    expect(await finishedAtOf(hike.id)).toBeNull();
  });

  it('requires a login', async () => {
    const { id: hikerId } = await login('HIKER');
    const hike = await inProgressHike(hikerId);

    await request(app).post(`/api/hikes/${hike.id}/finish`).expect(401);
    expect(await finishedAtOf(hike.id)).toBeNull();
  });

  it.each(['EMPLOYEE', 'WARDEN'])('refuses the role %s and finishes nothing', async (role) => {
    const { id: hikerId } = await login('HIKER');
    const { agent: staff } = await login(role);
    const hike = await inProgressHike(hikerId);

    await staff.post(`/api/hikes/${hike.id}/finish`).expect(403);
    expect(await finishedAtOf(hike.id)).toBeNull();
  });
});
