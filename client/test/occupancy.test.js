import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bookedLabel, bookedOf, FREE, freeLabel, FULL, occupancyState, PARTIAL } from '../src/lib/occupancy.js';

test('a table or slot with no seat booked is free', () => {
  assert.equal(occupancyState(0, 4), FREE);
});

test('a table or slot with some seats booked and some free is partial', () => {
  assert.equal(occupancyState(3, 4), PARTIAL);
  assert.equal(occupancyState(16, 20), PARTIAL);
});

test('a table or slot with no seat free is full', () => {
  assert.equal(occupancyState(4, 4), FULL);
  assert.equal(occupancyState(27, 27), FULL);
});

test('the numbers are booked seats out of the seats', () => {
  assert.equal(bookedOf(16, 20), '16/20');
  assert.equal(bookedOf(0, 35), '0/35');
});

test('the slot says how many seats are free, or that it is full', () => {
  assert.equal(freeLabel(4), '4 free');
  assert.equal(freeLabel(35), '35 free');
  assert.equal(freeLabel(0), 'full');
});

test('screen readers hear the booked seats of a table in words', () => {
  assert.equal(bookedLabel(3, 4), '3 of 4 seats booked');
  assert.equal(bookedLabel(0, 1), '0 of 1 seat booked');
});
