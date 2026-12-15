import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app.js';
import { close, run } from '../../src/dao/db.js';
import * as users from '../../src/dao/users.js';
import { hash } from '../../src/passwordHasher.js';

const pattern = 'mh23-api-%@example.com';
const password = 'password123';
const ada = { firstName: 'Ada', lastName: 'Rossi', phone: null };
const ben = { firstName: 'Ben', lastName: 'Verdi', phone: '+39 3331234567' };
const body = {
  destination: 'Lake', route: 'Ridge', passagePoints: [],
  departureAt: '2090-07-18T10:00', returnAt: '2090-07-18T18:00',
};
const clean = async () => {
  await run('DELETE FROM hike WHERE hiker_id IN (SELECT id FROM app_user WHERE email LIKE $1)', [pattern]);
  await run('DELETE FROM app_user WHERE email LIKE $1', [pattern]);
};
async function login(suffix, role = 'HIKER') {
  const email = `mh23-api-${suffix.toLowerCase()}@example.com`;
  await users.insert({ firstName: 'Contact', lastName: 'Hiker', email, phone: '+393331234567', role, passwordHash: await hash(password) });
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password }).expect(200);
  return agent;
}
beforeEach(clean);
afterAll(async () => { await clean(); await close(); });

describe('MH-23 hike party API', () => {
  it.each([
    {}, { partySize: 1, partyMembers: [] }, { partySize: 5, partyMembers: [ada] },
    { partySize: 3, partyMembers: [ada, ben] }, { partySize: null, partyMembers: [ada, ben] },
  ])('registers and lists a party %j', async (party) => {
    const agent = await login('owner');
    const saved = (await agent.post('/api/hikes').send({ ...body, ...party }).expect(201)).body;
    expect(saved).toMatchObject({ partySize: party.partySize ?? null, partyMembers: party.partyMembers ?? [] });
    expect((await agent.get('/api/hikes').expect(200)).body).toEqual([saved]);
  });
  it('updates, removes and clears members while preserving route and timings', async () => {
    const agent = await login('owner');
    const saved = (await agent.post('/api/hikes').send(body).expect(201)).body;
    for (const party of [
      { partySize: 4, partyMembers: [ada, ben] },
      { partySize: null, partyMembers: [ben, { ...ada, firstName: 'Anna' }] },
      { partySize: 4, partyMembers: [ben] },
      { partySize: null, partyMembers: [] },
    ]) {
      const updated = (await agent.put(`/api/hikes/${saved.id}/party`).send(party).expect(200)).body;
      expect(updated).toEqual({ ...saved, ...party });
      expect((await agent.get('/api/hikes').expect(200)).body).toEqual([updated]);
    }
  });
  it('rejects invalid input without changing the saved party', async () => {
    const agent = await login('owner');
    const saved = (await agent.post('/api/hikes').send({ ...body, partySize: 3, partyMembers: [ada] }).expect(201)).body;
    for (const party of [
      { partySize: 1, partyMembers: [ada] }, { partySize: null },
      { partyMembers: [] }, { partySize: null, partyMembers: [{ firstName: 'Ada' }] },
      { partySize: null, partyMembers: [], departureAt: body.departureAt },
    ]) await agent.put(`/api/hikes/${saved.id}/party`).send(party).expect(400);
    expect((await agent.get('/api/hikes').expect(200)).body).toEqual([saved]);
  });
  it('enforces authentication, hiker role and ownership', async () => {
    const owner = await login('owner');
    const saved = (await owner.post('/api/hikes').send(body).expect(201)).body;
    const url = `/api/hikes/${saved.id}/party`;
    const party = { partySize: 2, partyMembers: [ada] };
    await request(app).put(url).send(party).expect(401);
    for (const role of ['EMPLOYEE', 'WARDEN']) {
      await (await login(role, role)).put(url).send(party).expect(403);
    }
    await (await login('other')).put(url).send(party).expect(404);
    await owner.put('/api/hikes/2147483648/party').send(party).expect(404);
    expect((await owner.get('/api/hikes').expect(200)).body).toEqual([saved]);
  });
  it('returns saved details for a started hike and exposes its party to staff', async () => {
    const owner = await login('owner');
    const party = { partySize: null, partyMembers: [ada, ben] };
    const saved = (await owner.post('/api/hikes').send({ ...body, ...party }).expect(201)).body;
    await run("UPDATE hike SET departure_at = NOW() - INTERVAL '1 hour', return_at = NOW() + INTERVAL '1 hour' WHERE id = $1", [saved.id]);
    const res = await owner.put(`/api/hikes/${saved.id}/party`).send({ partySize: 1, partyMembers: [] }).expect(422);
    expect(res.body).toMatchObject({ code: 'HIKE_STARTED', details: { hike: { ...party, status: 'IN_PROGRESS' } } });
    for (const role of ['EMPLOYEE', 'WARDEN']) {
      const staff = await login(role, role);
      const active = (await staff.get('/api/staff/hikes/active').expect(200)).body;
      expect(active.find(({ id }) => id === saved.id)).toMatchObject({ ...party, hiker: { phone: '+393331234567' } });
    }
  });
  it.each(['cancelled', 'completed'])('refuses edits of a %s hike with its saved party', async (state) => {
    const owner = await login('owner');
    const party = { partySize: 3, partyMembers: [ada] };
    const saved = (await owner.post('/api/hikes').send({ ...body, ...party }).expect(201)).body;
    if (state === 'completed') {
      await run("UPDATE hike SET departure_at = NOW() - INTERVAL '1 hour', return_at = NOW() + INTERVAL '1 hour' WHERE id = $1", [saved.id]);
    }
    await owner.post(`/api/hikes/${saved.id}/finish`).send({}).expect(200);
    const res = await owner.put(`/api/hikes/${saved.id}/party`).send({ partySize: 1, partyMembers: [] }).expect(409);
    expect(res.body).toMatchObject({ code: 'HIKE_ALREADY_FINISHED', details: { hike: { ...party, status: state.toUpperCase() } } });
    expect((await owner.get('/api/hikes').expect(200)).body[0]).toMatchObject(party);
  });
});
