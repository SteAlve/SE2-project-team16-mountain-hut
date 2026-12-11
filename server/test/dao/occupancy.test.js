// MH-12 Monitor occupancy: the booked seats of each table, read from the real database. The dates are
// in 2090 and the table sets are named "test-", so cleanBookingData() removes what a test creates.
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { close, run } from '../../src/dao/db.js';
import * as bookings from '../../src/dao/bookings.js';
import * as slots from '../../src/dao/slots.js';
import { cleanBookingData, createHiker, createSlot, createSlotWithoutTableSet } from '../helpers/bookingFixtures.js';

const clean = async () => {
  await cleanBookingData();
  await run("DELETE FROM app_user WHERE email LIKE 'occupancy.%@example.com'");
};

let hikers;
beforeEach(async () => {
  await clean();
  hikers = [];
  for (const name of ['a', 'b', 'c']) hikers.push(await createHiker(`occupancy.${name}@example.com`));
});
afterAll(async () => {
  await clean();
  await close();
});

// A booking of `hiker` on a slot: `seats` are the seats on each table, in order of table (0 for none).
const book = (slot, hiker, seats) => {
  const tableAssignments = seats
    .map((seatCount, index) => ({ tableId: slot.tableIds[index], seatCount }))
    .filter(({ seatCount }) => seatCount > 0);
  const partySize = seats.reduce((sum, seatCount) => sum + seatCount, 0);
  return bookings.createWithTableAssignments({ hikerId: hiker.id, slotId: slot.slotId, partySize, tableAssignments });
};
const cancel = (booking) => bookings.cancelBooking({ bookingId: booking.id, cancelledAt: new Date() });

const seat = (slot, tableNumber, bookedSeats) => ({ slotId: slot.slotId, tableNumber, bookedSeats });

describe('slots dao, the booked seats of the slots from a day to another', () => {
  const between = (from, to) => slots.findBookedSeatsBetween(from, to);

  it('lists nothing when nothing is booked, also for a slot that has a table set', async () => {
    await createSlot({ date: '2090-02-10' });
    expect(await between('2090-02-01', '2090-02-28')).toEqual([]);
  });

  it('gives the booked seats of each table, only the tables that have some, as numbers', async () => {
    const slot = await createSlot({ date: '2090-02-10', seats: [6, 4, 2] });
    await book(slot, hikers[0], [4, 0, 1]);

    const rows = await between('2090-02-10', '2090-02-10');
    expect(rows).toEqual([seat(slot, 1, 4), seat(slot, 3, 1)]);
    expect(typeof rows[0].bookedSeats).toBe('number');
  });

  it('gives one row for each table of a booking split on more tables', async () => {
    const slot = await createSlot({ date: '2090-02-10', seats: [4, 4] });
    await book(slot, hikers[0], [4, 3]);
    expect(await between('2090-02-10', '2090-02-10')).toEqual([seat(slot, 1, 4), seat(slot, 2, 3)]);
  });

  it('adds up the seats that different bookings have on a table', async () => {
    const slot = await createSlot({ date: '2090-02-10', seats: [6, 4] });
    await book(slot, hikers[0], [2, 1]);
    await book(slot, hikers[1], [3, 0]);
    await book(slot, hikers[2], [0, 2]);
    expect(await between('2090-02-10', '2090-02-10')).toEqual([seat(slot, 1, 5), seat(slot, 2, 3)]);
  });

  it('does not count a cancelled booking, and drops a table that only had cancelled ones', async () => {
    const slot = await createSlot({ date: '2090-02-10', seats: [6, 4] });
    const kept = await book(slot, hikers[0], [2, 0]);
    const first = await book(slot, hikers[1], [3, 0]);
    const second = await book(slot, hikers[2], [0, 4]);
    await cancel(first);
    await cancel(second);

    expect(await between('2090-02-10', '2090-02-10')).toEqual([seat(slot, 1, 2)]);
    await cancel(kept);
    expect(await between('2090-02-10', '2090-02-10')).toEqual([]);
  });

  it('lists the slots of the days asked, both included, and none of the others, in order of slot and table', async () => {
    const before = await createSlot({ date: '2090-02-09', seats: [4] });
    const first = await createSlot({ date: '2090-02-10', startsAt: '19:00', endsAt: '20:00', seats: [4, 4] });
    const second = await createSlot({ date: '2090-02-11', seats: [4] });
    const after = await createSlot({ date: '2090-02-12', seats: [4] });
    for (const slot of [before, first, second, after]) await book(slot, hikers[0], [1, ...(slot === first ? [2] : [])]);

    expect(await between('2090-02-10', '2090-02-11')).toEqual([seat(first, 1, 1), seat(first, 2, 2), seat(second, 1, 1)]);
    expect(await between('2090-02-10', '2090-02-10')).toEqual([seat(first, 1, 1), seat(first, 2, 2)]);
  });

  it('keeps apart the slots of one day, and the slots that share a table set', async () => {
    const lunch = await createSlot({ date: '2090-02-10', startsAt: '12:00', endsAt: '13:00', seats: [4] });
    const dinner = await createSlot({ date: '2090-02-10', startsAt: '19:00', endsAt: '20:00', seats: [4] });
    // The same table set, hence the same table numbers, on another day.
    const next = await slots.insert({ serviceDate: '2090-02-11', startsAt: '12:00', endsAt: '13:00', tableSetId: lunch.tableSetId });
    await book(lunch, hikers[0], [3]);
    await book(dinner, hikers[1], [1]);

    expect(await between('2090-02-10', '2090-02-11')).toEqual([seat(lunch, 1, 3), seat(dinner, 1, 1)]);
    expect((await slots.findById(next.slotId)).tableSetId).toBe(lunch.tableSetId);
  });

  it('lists nothing for a slot without a table set, which cannot be booked', async () => {
    await createSlotWithoutTableSet('2090-02-10');
    expect(await between('2090-02-10', '2090-02-10')).toEqual([]);
  });
});

describe('slots dao, the booked seats of one slot', () => {
  it('gives the booked seats of the slot in the same shape, ordered by table', async () => {
    const slot = await createSlot({ date: '2090-03-10', seats: [4, 4, 2] });
    await book(slot, hikers[0], [1, 0, 2]);
    await book(slot, hikers[1], [0, 3, 0]);
    expect(await slots.findBookedSeatsBySlot(slot.slotId)).toEqual([seat(slot, 1, 1), seat(slot, 2, 3), seat(slot, 3, 2)]);
  });

  it('does not give the seats booked on another slot, nor the cancelled ones', async () => {
    const slot = await createSlot({ date: '2090-03-10', seats: [6] });
    const other = await createSlot({ date: '2090-03-10', startsAt: '19:00', endsAt: '20:00', seats: [6] });
    await book(slot, hikers[0], [2]);
    const cancelled = await book(slot, hikers[1], [3]);
    await book(other, hikers[2], [5]);
    await cancel(cancelled);

    expect(await slots.findBookedSeatsBySlot(slot.slotId)).toEqual([seat(slot, 1, 2)]);
    expect(await slots.findBookedSeatsBySlot(other.slotId)).toEqual([seat(other, 1, 5)]);
  });

  it('gives nothing for a slot without bookings and for a slot that does not exist', async () => {
    const slot = await createSlot({ date: '2090-03-10' });
    expect(await slots.findBookedSeatsBySlot(slot.slotId)).toEqual([]);
    expect(await slots.findBookedSeatsBySlot(999999999)).toEqual([]);
  });

  it('is what the list of a period gives for that slot', async () => {
    const slot = await createSlot({ date: '2090-03-10', seats: [4, 4] });
    const other = await createSlot({ date: '2090-03-11', seats: [4, 4] });
    await book(slot, hikers[0], [2, 2]);
    await book(other, hikers[1], [1, 0]);

    const list = await slots.findBookedSeatsBetween('2090-03-10', '2090-03-11');
    for (const { slotId } of [slot, other]) {
      expect(await slots.findBookedSeatsBySlot(slotId)).toEqual(list.filter((row) => row.slotId === slotId));
    }
  });
});
