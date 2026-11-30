import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasStarted, isMenuLocked } from '../src/lib/staffSlots.js';

const DAY = '2026-07-18';
const at = (h, min) => new Date(2026, 6, 18, h, min);

test('a menu is open before its slot starts', () => {
  assert.equal(isMenuLocked(DAY, '19:00', at(18, 59)), false);
});

test('a menu is locked at the exact start of its slot, as on the server', () => {
  assert.equal(isMenuLocked(DAY, '19:00', at(19, 0)), true);
});

test('a menu is locked after its slot starts', () => {
  assert.equal(isMenuLocked(DAY, '19:00', at(19, 1)), true);
});

test('a reservation by the staff is still open at the exact start (MH-07)', () => {
  assert.equal(hasStarted(DAY, '19:00', at(19, 0)), false);
  assert.equal(hasStarted(DAY, '19:00', at(19, 1)), true);
});
