import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mockFetch } from '../src/api/mockServer.js';

const hike = {
  start: 'Pian del Re',
  destination: 'Cima Rossa',
  route: 'Via the ridge',
  passagePoints: ['Colle Basso'],
  departureAt: '2090-07-18T07:30',
  returnAt: '2090-07-18T17:00',
};

test('mock registration validates fields before applying the hut start rule', async (context) => {
  globalThis.window = { location: { origin: 'http://localhost' } };
  context.after(() => { delete globalThis.window; });

  const cases = [
    [{ destination: '' }, 'destination is required'],
    [{ passagePoints: [''] }, 'passagePoints must be a list of at most 100 short lines'],
    [{ returnAt: '17:00' }, 'returnAt must be YYYY-MM-DDTHH:MM'],
    [{}, 'start must be null (the hut)'],
    [{ returnAt: hike.departureAt }, 'start must be null (the hut)'],
    [{ start: null, returnAt: hike.departureAt }, 'The return must be after the departure'],
  ];

  await Promise.all(cases.map(async ([fields, message]) => {
    const response = await mockFetch('/api/hikes', {
      method: 'POST',
      body: JSON.stringify({ ...hike, ...fields }),
    });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: 'ValidationError', message });
  }));
});

const send = async (path, method, body) => {
  const response = await mockFetch(`/api${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: response.status, data: response.status === 204 ? null : await response.json() };
};

const luca = { firstName: 'Luca', lastName: 'Ferrari', phone: null };
const marco = { firstName: 'Marco', lastName: 'Bianchi', phone: '+39 333 7654321' };
const unknown = { partySize: null, partyMembers: [luca] };

test('mock party replacement checks limits and ownership and persists only valid whole parties', async (context) => {
  globalThis.window = { location: { origin: 'http://localhost' } };
  context.after(() => { delete globalThis.window; });
  const post = { ...hike, start: null, partySize: 4, partyMembers: [{ ...marco, firstName: ' Marco ' }, { ...luca, phone: '' }] };
  const registered = await send('/hikes', 'POST', post);
  assert.equal(registered.status, 201);
  assert.deepEqual(registered.data.partyMembers, [marco, luca]);
  const { id } = registered.data;
  const endpoint = `/hikes/${id}/party`;
  const invalid = [
    {}, { partySize: 101, partyMembers: [] }, { partySize: 1.5, partyMembers: [] },
    { partySize: null, partyMembers: null }, { partyMembers: [] }, { partySize: null },
    { ...unknown, partySize: 1 }, { ...unknown, route: 'Changed route' },
    { ...unknown, partyMembers: Array(100).fill(luca) },
    { ...unknown, partyMembers: [{ ...luca, firstName: '  ' }] },
    { ...unknown, partyMembers: [{ ...luca, lastName: 'Ferrari\nBianchi' }] },
    { ...unknown, partyMembers: [{ ...luca, firstName: 'x'.repeat(101) }] },
    { ...unknown, partyMembers: [{ ...luca, phone: 'abc' }] },
    { ...unknown, partyMembers: [{ ...luca, phone: '1'.repeat(31) }] },
    { ...unknown, partyMembers: [{ ...luca, phone: ' ' }] },
    { ...unknown, partyMembers: [{ ...luca, id: 2 }] },
  ];
  await Promise.all(invalid.map(async (party) => assert.equal((await send(endpoint, 'PUT', party)).status, 400)));
  assert.equal((await send('/hikes/0/party', 'PUT', unknown)).status, 400);
  assert.equal((await send('/hikes', 'POST', { ...post, ...unknown, partySize: 1 })).status, 400);
  const unchanged = await send('/hikes', 'GET');
  assert.deepEqual(unchanged.data.find((item) => item.id === id), registered.data);

  await send('/auth/login', 'POST', { email: 'luca.bianchi@example.com' });
  assert.equal((await send(endpoint, 'PUT', unknown)).status, 404);
  await send('/auth/login', 'POST', { email: 'employee@example.com' });
  assert.equal((await send(endpoint, 'PUT', unknown)).status, 403);
  await send('/auth/logout', 'POST');
  assert.equal((await send(endpoint, 'PUT', unknown)).status, 401);
  await send('/auth/login', 'POST', { email: 'anna.rossi@example.com' });

  const limit = { partySize: 100, partyMembers: Array(99).fill(luca) };
  const full = await send(endpoint, 'PUT', limit);
  assert.deepEqual(full, { status: 200, data: { ...registered.data, ...limit } });
  const updated = await send(endpoint, 'PUT', unknown);
  assert.deepEqual(updated, { status: 200, data: { ...registered.data, ...unknown } });
  const list = await send('/hikes', 'GET');
  assert.deepEqual(list.data.find((item) => item.id === id), updated.data);
});

test('mock conflicts return saved parties and staff sees active parties with contact phone', async (context) => {
  globalThis.window = { location: { origin: 'http://localhost' } };
  context.after(() => { delete globalThis.window; });
  context.mock.timers.enable({ apis: ['Date'], now: new Date('2090-07-20T05:29:00Z') });

  const post = { ...hike, start: null, departureAt: '2090-07-20T07:30', returnAt: '2090-07-20T17:00', ...unknown };
  const registered = await send('/hikes', 'POST', post);
  assert.equal(registered.status, 201);
  const { id } = registered.data;
  const doneLater = await send('/hikes', 'POST', { ...post, departureAt: '2090-07-21T07:30', returnAt: '2090-07-21T17:00' });
  const cancelled = await send(`/hikes/${doneLater.data.id}/finish`, 'POST', {});
  assert.equal(cancelled.data.status, 'CANCELLED');
  const replacement = { partySize: 3, partyMembers: [marco] };
  const afterCancel = await send(`/hikes/${cancelled.data.id}/party`, 'PUT', replacement);
  assert.equal(afterCancel.status, 409);
  assert.equal(afterCancel.data.code, 'HIKE_ALREADY_FINISHED');
  assert.deepEqual(afterCancel.data.details.hike, cancelled.data);

  assert.equal((await send('/staff/hikes/active', 'GET')).status, 403);
  context.mock.timers.setTime(new Date('2090-07-20T05:30:00Z').getTime());
  const afterStart = await send(`/hikes/${id}/party`, 'PUT', replacement);
  assert.equal(afterStart.status, 422);
  assert.equal(afterStart.data.code, 'HIKE_STARTED');
  assert.deepEqual(afterStart.data.details.hike, { ...registered.data, status: 'IN_PROGRESS' });

  for (const role of ['employee', 'warden']) {
    await send('/auth/login', 'POST', { email: `${role}@example.com` });
    const active = await send('/staff/hikes/active', 'GET');
    assert.equal(active.status, 200);
    const item = active.data.find((candidate) => candidate.id === id);
    assert.equal(item.partySize, null);
    assert.deepEqual(item.partyMembers, [luca]);
    assert.equal(item.hiker.phone, '+39 333 123 4567');
    assert.equal(item.state, 'ON_TIME');
    assert.equal('status' in item, false);
    assert.equal(active.data.some((candidate) => candidate.id === cancelled.data.id), false);
  }

  await send('/auth/login', 'POST', { email: 'anna.rossi@example.com' });
  const finished = await send(`/hikes/${id}/finish`, 'POST', {});
  assert.equal(finished.data.status, 'COMPLETED');
  const afterFinish = await send(`/hikes/${id}/party`, 'PUT', replacement);
  assert.equal(afterFinish.status, 409);
  assert.equal(afterFinish.data.code, 'HIKE_ALREADY_FINISHED');
  assert.deepEqual(afterFinish.data.details.hike, finished.data);
});
