import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scheduleHikeDeparture } from '../src/hooks/scheduleHikeRefresh.js';

test('refreshes once when a hike reaches its departure in the hut time zone', (context) => {
  context.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date('2027-07-17T05:59:50Z') });
  const reload = context.mock.fn();
  const cancel = scheduleHikeDeparture('2027-07-17T08:00', reload);
  context.mock.timers.tick(9_999);
  assert.equal(reload.mock.callCount(), 0);
  context.mock.timers.tick(1);
  assert.equal(reload.mock.callCount(), 1);
  context.mock.timers.tick(60_000);
  assert.equal(reload.mock.callCount(), 1);
  cancel();
});

test('a long wait reschedules its timeout and can still be cleaned up', (context) => {
  const timeoutLimit = 2_147_483_647;
  const now = new Date('2027-07-01T06:00:00Z');
  const departure = '2027-08-01T08:00';
  const remaining = new Date('2027-08-01T06:00:00Z') - now - timeoutLimit;
  context.mock.timers.enable({ apis: ['Date', 'setTimeout'], now });
  const reload = context.mock.fn();
  const removed = context.mock.fn();
  const cancel = scheduleHikeDeparture(departure, reload);
  const removeTimer = scheduleHikeDeparture(departure, removed);

  context.mock.timers.tick(timeoutLimit);
  assert.equal(reload.mock.callCount(), 0);
  assert.equal(removed.mock.callCount(), 0);
  removeTimer();
  context.mock.timers.tick(remaining - 1);
  assert.equal(reload.mock.callCount(), 0);
  context.mock.timers.tick(1);
  assert.equal(reload.mock.callCount(), 1);
  assert.equal(removed.mock.callCount(), 0);
  cancel();
});
