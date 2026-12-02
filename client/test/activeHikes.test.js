import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hikerName, hikersOnHike, REFRESH_MS, returnParts, updatedLine } from '../src/lib/activeHikes.js';

const hike = (id, hikerId) => ({
  id,
  destination: 'Lago Chiaretto',
  departureAt: '2027-07-17T08:00',
  returnAt: '2027-07-18T15:30',
  hiker: { id: hikerId, firstName: 'Luca', lastName: 'Bianchi' },
});

test('the list refreshes by itself every 5 minutes', () => {
  assert.equal(REFRESH_MS, 300000);
});

test('the count says how many hikers are on a hike, one or more', () => {
  assert.equal(hikersOnHike([hike(1, 7)]), '1 hiker on a hike');
  assert.equal(hikersOnHike([hike(1, 7), hike(2, 8), hike(3, 9)]), '3 hikers on a hike');
});

test('a hiker with two hikes on the list (one late, one started) is counted once', () => {
  assert.equal(hikersOnHike([hike(1, 7), hike(2, 7), hike(3, 8)]), '2 hikers on a hike');
});

test('the time of the last update is the hut time, hours and minutes', () => {
  // 12:20 UTC is 14:20 at the hut in summer (UTC+2).
  assert.equal(updatedLine(new Date(Date.UTC(2027, 6, 17, 12, 20, 45))), 'Updated 14:20');
});

test('the expected return is the time and the day, also when it is not the departure day', () => {
  assert.deepEqual(returnParts(hike(1, 7)), { time: '15:30', day: 'Sun 18 Jul' });
});

test('the hiker is shown by first and last name', () => {
  assert.equal(hikerName(hike(1, 7)), 'Luca Bianchi');
});
