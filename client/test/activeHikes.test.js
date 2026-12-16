import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activePartyCount, hikerName, REFRESH_MS, returnParts, updatedLine } from '../src/lib/activeHikes.js';

const hike = (id, hikerId, partySize = null, partyMembers = []) => ({
  id,
  destination: 'Lago Chiaretto',
  departureAt: '2027-07-17T08:00',
  returnAt: '2027-07-18T15:30',
  hiker: { id: hikerId, firstName: 'Luca', lastName: 'Bianchi' },
  partySize, partyMembers,
});

test('the list refreshes by itself every 5 minutes', () => {
  assert.equal(REFRESH_MS, 300000);
});

test('known totals are exact and the header uses singular, plural and zero', () => {
  assert.equal(activePartyCount([]), '0 hikes · 0 people');
  assert.equal(activePartyCount([hike(1, 7, 1)]), '1 hike · 1 person');
  assert.equal(activePartyCount([hike(1, 7, 4), hike(2, 8, 4), hike(3, 9, 1)]), '3 hikes · 9 people');
});

test('unknown parties contribute their identified members and every active hike counts', () => {
  const member = { firstName: 'Marco', lastName: 'Rossi', phone: null };
  assert.equal(activePartyCount([hike(1, 7)]), '1 hike · at least 1 person');
  assert.equal(activePartyCount([hike(1, 7, 4), hike(2, 7, null, [member]), hike(3, 8, 1), hike(4, 9, 3)]),
    '4 hikes · at least 10 people');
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
