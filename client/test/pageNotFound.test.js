import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { closestPage, showsHutLink } from '../src/lib/pageNotFound.js';
import { CLIENT_PAGES } from '../../server/src/clientPages.js';

const label = (pathname, role) => closestPage(pathname, role).label;

test('a hiker goes to the page the address is under (screen 1)', () => {
  assert.equal(label('/hikes/999', 'HIKER'), 'My hikes');
  assert.equal(label('/bookings/12', 'HIKER'), 'My bookings');
  assert.equal(label('/book/2027-07-17', 'HIKER'), 'Book a table');
});

test('case and a final slash do not count, as in the router', () => {
  assert.equal(label('/Hikes/999/', 'HIKER'), 'My hikes');
});

// The router decodes each part of the address: /%68ikes is /hikes. A wrong encoding is left as it is.
test('an encoded address is read as the router reads it', () => {
  assert.equal(label('/%68ikes/999', 'HIKER'), 'My hikes');
  assert.equal(label('/%48IKES/%61ctive/5', 'EMPLOYEE'), 'Active hikes');
  // An encoded "/" is not a "/": "/hikes%2F999" is not under "/hikes".
  assert.equal(label('/hikes%2F999', 'HIKER'), 'Book a table');
  assert.equal(label('/hikes/%E0%A4%A', 'HIKER'), 'My hikes');
  assert.equal(label('/%', 'HIKER'), 'Book a table');
});

test('only a whole part of the address counts', () => {
  // "/hikesx" is not under "/hikes", "/booking" is not "/bookings"
  assert.equal(label('/hikesx', 'HIKER'), 'Book a table');
  assert.equal(label('/booking', 'HIKER'), 'Book a table');
});

test('the staff goes to the page the address is under, the longest one first', () => {
  assert.equal(label('/hikes/active/5', 'EMPLOYEE'), 'Active hikes');
  assert.equal(label('/reservations/new/3', 'WARDEN'), 'Reservations');
  assert.equal(label('/slots/2027-07-17', 'WARDEN'), 'Slots & tables');
});

test('with no page close to the address, the start page of the role (screen 2)', () => {
  assert.equal(label('/hikes/999', 'EMPLOYEE'), 'Slots & tables');
  assert.equal(label('/hikes/999', 'WARDEN'), 'Slots & tables');
  assert.equal(label('/does-not-exist', 'HIKER'), 'Book a table');
});

test('nobody logged in: a public page, otherwise The hut (screen 3)', () => {
  assert.equal(label('/hikes/999', undefined), 'The hut');
  assert.equal(label('/book/2027-07-17', undefined), 'Book a table');
});

test('The hut never counts as the page an address is under', () => {
  assert.equal(closestPage('/x', undefined).path, '/');
  assert.equal(label('/x', 'EMPLOYEE'), 'Slots & tables');
});

test('an unknown role goes to The hut', () => {
  assert.equal(label('/hikes/999', 'GUIDE'), 'The hut');
});

test('the link to The hut is left out when the button goes there', () => {
  assert.equal(showsHutLink(closestPage('/hikes/999', 'HIKER')), true);
  assert.equal(showsHutLink(closestPage('/hikes/999', undefined)), false);
});

// The server answers 404 for the addresses it does not know (server/src/clientPages.js).
// A page added to the router and not there would be drawn, but with 404.
test('the server knows the same pages as the router', async () => {
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const routes = [...app.matchAll(/path="([^"]+)"/g)].map(([, path]) => path).filter((path) => path !== '*');
  assert.deepEqual([...routes].sort(), [...CLIENT_PAGES].sort());
});
