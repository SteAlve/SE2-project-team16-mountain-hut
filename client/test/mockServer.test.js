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
