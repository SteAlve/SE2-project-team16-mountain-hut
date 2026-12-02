import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bookedMeanwhileAlert, copiedNotice, count, periodLabel, replaceLine } from '../src/lib/copyWeek.js';

const source = { from: '2026-11-30', to: '2026-12-06', slotCount: 5 };
const first = { from: '2026-12-07', to: '2026-12-13', slotCount: 2 };
const second = { from: '2026-12-21', to: '2026-12-27', slotCount: 0 };
const third = { from: '2027-01-04', to: '2027-01-10', slotCount: 1 };

test('a count says one thing in the singular and the others in the plural (#185: "1 booking")', () => {
  assert.equal(count(1, 'booking'), '1 booking');
  assert.equal(count(2, 'booking'), '2 bookings');
  assert.equal(count(0, 'slot'), '0 slots');
});

test('a period is named by its first and last day', () => {
  assert.equal(periodLabel(source), 'Mon 30 Nov – Sun 6 Dec');
});

test('the confirmation says how many slots of the copied period replace the old ones', () => {
  assert.equal(
    replaceLine(first, source),
    'has 2 slots and no bookings. They will be deleted and replaced by the 5 slots of Mon 30 Nov – Sun 6 Dec.',
  );
});

test('the confirmation of a single slot says "It" and "1 slot"', () => {
  assert.equal(
    replaceLine(third, { ...source, slotCount: 1 }),
    'has 1 slot and no bookings. It will be deleted and replaced by the 1 slot of Mon 30 Nov – Sun 6 Dec.',
  );
});

test('the notice after the copy lists the periods it went to', () => {
  assert.equal(
    copiedNotice(source, [first]),
    'Copied Mon 30 Nov – Sun 6 Dec to 1 continuation period: Mon 7 Dec – Sun 13 Dec.',
  );
  assert.equal(
    copiedNotice(source, [first, second, third]),
    'Copied Mon 30 Nov – Sun 6 Dec to 3 continuation periods: Mon 7 Dec – Sun 13 Dec, Mon 21 Dec – Sun 27 Dec and Mon 4 Jan – Sun 10 Jan.',
  );
});

test('the 409 alert names the periods that got a booking, or stays general when they are not known', () => {
  assert.equal(bookedMeanwhileAlert([first]), 'Mon 7 Dec – Sun 13 Dec now has a booking. Nothing was copied.');
  assert.equal(
    bookedMeanwhileAlert([first, second]),
    'Mon 7 Dec – Sun 13 Dec and Mon 21 Dec – Sun 27 Dec now have a booking. Nothing was copied.',
  );
  assert.equal(bookedMeanwhileAlert([]), 'A selected continuation period now has a booking. Nothing was copied.');
});
