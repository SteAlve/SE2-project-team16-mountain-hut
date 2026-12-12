// MH-12 Monitor occupancy: the use cases that answer a slot to the staff (listStaffSlots, assignTableSet,
// createStaffSlot) with its booked and free seats, on in-memory daos.
import { describe, expect, it, vi } from 'vitest';
import { ConflictError, ForbiddenError, NotFoundError } from '../../src/domain/errors.js';
import { makeAssignTableSet } from '../../src/usecases/assignTableSet.js';
import { makeCreateStaffSlot } from '../../src/usecases/createStaffSlot.js';
import { makeListStaffSlots } from '../../src/usecases/listStaffSlots.js';

const employee = { id: 1, role: 'EMPLOYEE' };
const warden = { id: 2, role: 'WARDEN' };
const hiker = { id: 3, role: 'HIKER' };

// Tables 1 (6 seats) and 2 (4 seats): 10 seats. The dao gives the tables in any order.
const lunch = { tableSetId: 3, name: 'Lunch', tables: [{ tableNumber: 2, capacity: 4 }, { tableNumber: 1, capacity: 6 }] };
const dinner = { tableSetId: 4, name: 'Dinner', tables: [{ tableNumber: 1, capacity: 2 }] };

const row = (slotId, serviceDate, startsAt, tableSetId = null) => ({
  slotId, serviceDate, startsAt, endsAt: '23:00:00', tableSetId,
});

// Daos with the calls counted. `booked` is what the dao of the booked seats answers
// ([{ slotId, tableNumber, bookedSeats }]); a cancelled booking is already left out of it by the query.
function setup({ slots = [], booked = [], sets = [lunch, dinner] } = {}) {
  const slotRows = slots.map((slot) => ({ ...slot }));
  const slotDao = {
    // As the real dao: every read answers new objects, so a row read before an assignment does not change after it.
    findById: vi.fn(async (id) => {
      const slot = slotRows.find((r) => r.slotId === id);
      return slot === undefined ? null : { ...slot };
    }),
    findBetween: vi.fn(async (from, to) => slotRows
      .filter((slot) => slot.serviceDate >= from && slot.serviceDate <= to).map((slot) => ({ ...slot }))),
    findBookedSeatsBetween: vi.fn(async (from, to) => {
      const inPeriod = new Set(slotRows.filter((slot) => slot.serviceDate >= from && slot.serviceDate <= to).map((slot) => slot.slotId));
      return booked.filter(({ slotId }) => inPeriod.has(slotId));
    }),
    findBookedSeatsBySlot: vi.fn(async (slotId) => booked.filter((entry) => entry.slotId === slotId)),
    insert: vi.fn(async () => {
      slotRows.push({ slotId: 100, serviceDate: '2090-07-17', startsAt: '12:00', endsAt: '13:00', tableSetId: null });
      return { slotId: 100 };
    }),
    findOverlapping: vi.fn(async () => null),
    assignTableSet: vi.fn(async (slotId, tableSetId) => {
      const slot = slotRows.find((r) => r.slotId === slotId);
      if (slot.tableSetId !== null) return false;
      slot.tableSetId = tableSetId;
      return true;
    }),
  };
  const tableSets = {
    findByIds: vi.fn(async (ids) => sets.filter((set) => ids.includes(set.tableSetId))),
    findById: vi.fn(async (id) => sets.find((set) => set.tableSetId === id) ?? null),
  };
  return { slots: slotDao, tableSets };
}

const bookedOn = (slotId, tableNumber, bookedSeats) => ({ slotId, tableNumber, bookedSeats });
const tablesOf = (slot) => slot.tableSet.tables.map((table) => [table.tableNumber, table.bookedSeats]);

describe('listStaffSlots: the occupancy of each slot', () => {
  const list = (t, user = employee) => makeListStaffSlots(t)({ user, from: '2090-07-01', to: '2090-07-31' });

  it('gives each slot its booked and free seats, and each table the seats booked on it', async () => {
    const t = setup({
      slots: [row(1, '2090-07-17', '12:00:00', 3), row(2, '2090-07-17', '19:00:00', 4)],
      booked: [bookedOn(1, 1, 4), bookedOn(1, 2, 1), bookedOn(2, 1, 2)],
    });
    const [lunchSlot, dinnerSlot] = await list(t);
    expect(lunchSlot).toMatchObject({ slotId: 1, totalSeats: 10, bookedSeats: 5, freeSeats: 5 });
    expect(tablesOf(lunchSlot)).toEqual([[1, 4], [2, 1]]);
    expect(dinnerSlot).toMatchObject({ slotId: 2, totalSeats: 2, bookedSeats: 2, freeSeats: 0 });
  });

  it('does not mix the bookings of two slots that share a table set', async () => {
    const t = setup({
      slots: [row(1, '2090-07-17', '12:00:00', 3), row(2, '2090-07-18', '12:00:00', 3), row(3, '2090-07-19', '12:00:00', 3)],
      booked: [bookedOn(1, 1, 6), bookedOn(2, 2, 3)],
    });
    const slots = await list(t);
    expect(slots.map((slot) => slot.bookedSeats)).toEqual([6, 3, 0]);
    expect(slots.map(tablesOf)).toEqual([[[1, 6], [2, 0]], [[1, 0], [2, 3]], [[1, 0], [2, 0]]]);
  });

  it('has every seat free for a slot with a table set and no bookings', async () => {
    const t = setup({ slots: [row(1, '2090-07-17', '12:00:00', 3)] });
    expect((await list(t))[0]).toMatchObject({ totalSeats: 10, bookedSeats: 0, freeSeats: 10 });
  });

  it('has 0 seats, none booked and none free, for a slot without a table set', async () => {
    const t = setup({ slots: [row(1, '2090-07-17', '12:00:00')] });
    expect((await list(t))[0]).toMatchObject({ tableSet: null, totalSeats: 0, bookedSeats: 0, freeSeats: 0 });
  });

  it('shows a full slot with no free seat', async () => {
    const t = setup({ slots: [row(1, '2090-07-17', '12:00:00', 3)], booked: [bookedOn(1, 1, 6), bookedOn(1, 2, 4)] });
    expect((await list(t))[0]).toMatchObject({ bookedSeats: 10, freeSeats: 0 });
  });

  it('reads the booked seats once for the whole period, not once per slot', async () => {
    const t = setup({
      slots: [row(1, '2090-07-17', '12:00:00', 3), row(2, '2090-07-17', '19:00:00', 4), row(3, '2090-07-18', '12:00:00', 3)],
    });
    await list(t);
    expect(t.slots.findBookedSeatsBetween).toHaveBeenCalledTimes(1);
    expect(t.slots.findBookedSeatsBetween).toHaveBeenCalledWith('2090-07-01', '2090-07-31');
    expect(t.slots.findBookedSeatsBySlot).not.toHaveBeenCalled();
  });

  it('counts only the slots of the period', async () => {
    const t = setup({
      slots: [row(1, '2090-07-17', '12:00:00', 3), row(2, '2090-08-17', '12:00:00', 3)],
      booked: [bookedOn(1, 1, 2), bookedOn(2, 1, 6)],
    });
    const slots = await list(t);
    expect(slots.map((slot) => slot.slotId)).toEqual([1]);
    expect(slots[0].bookedSeats).toBe(2);
  });

  it('answers an empty list for a period without slots', async () => {
    expect(await list(setup())).toEqual([]);
  });

  it('lets the employee and the warden, and refuses a hiker before reading anything', async () => {
    const t = setup({ slots: [row(1, '2090-07-17', '12:00:00', 3)] });
    await expect(list(t, employee)).resolves.toHaveLength(1);
    await expect(list(t, warden)).resolves.toHaveLength(1);
    const untouched = setup({ slots: [row(1, '2090-07-17', '12:00:00', 3)] });
    await expect(list(untouched, hiker)).rejects.toBeInstanceOf(ForbiddenError);
    expect(untouched.slots.findBetween).not.toHaveBeenCalled();
    expect(untouched.slots.findBookedSeatsBetween).not.toHaveBeenCalled();
  });
});

describe('assignTableSet: the occupancy in its answer', () => {
  const assign = (t, slotId = 1, tableSetId = 3, user = employee) => makeAssignTableSet(t)({ user, slotId, tableSetId });

  it('gives the seats booked on the set when the slot had it already', async () => {
    const t = setup({ slots: [row(1, '2090-07-17', '12:00:00', 3)], booked: [bookedOn(1, 1, 4), bookedOn(1, 2, 2)] });
    const slot = await assign(t);
    expect(slot).toMatchObject({ slotId: 1, totalSeats: 10, bookedSeats: 6, freeSeats: 4 });
    expect(tablesOf(slot)).toEqual([[1, 4], [2, 2]]);
    expect(t.slots.findBookedSeatsBySlot).toHaveBeenCalledTimes(1);
    expect(t.slots.findBookedSeatsBySlot).toHaveBeenCalledWith(1);
    expect(t.slots.assignTableSet).not.toHaveBeenCalled();
  });

  it('does not count the bookings of another slot', async () => {
    const t = setup({ slots: [row(1, '2090-07-17', '12:00:00', 3), row(2, '2090-07-17', '19:00:00', 3)], booked: [bookedOn(2, 1, 6)] });
    expect(await assign(t, 1, 3)).toMatchObject({ bookedSeats: 0, freeSeats: 10 });
  });

  it('has everything free for a slot that gets its table set now, without reading any booking', async () => {
    const t = setup({ slots: [row(1, '2090-07-17', '12:00:00')], booked: [bookedOn(1, 1, 4)] });
    const slot = await assign(t);
    expect(slot).toMatchObject({ totalSeats: 10, bookedSeats: 0, freeSeats: 10 });
    expect(tablesOf(slot)).toEqual([[1, 0], [2, 0]]);
    expect(t.slots.assignTableSet).toHaveBeenCalledWith(1, 3);
    expect(t.slots.findBookedSeatsBySlot).not.toHaveBeenCalled();
  });

  it('reads no booking when it refuses: 409 for another table set, 404 for a missing slot or set, 403 for a hiker', async () => {
    const t = setup({ slots: [row(1, '2090-07-17', '12:00:00', 3)], booked: [bookedOn(1, 1, 4)] });
    await expect(assign(t, 1, 4)).rejects.toBeInstanceOf(ConflictError);
    await expect(assign(t, 9, 3)).rejects.toBeInstanceOf(NotFoundError);
    await expect(assign(t, 1, 99)).rejects.toBeInstanceOf(NotFoundError);
    await expect(assign(t, 1, 3, hiker)).rejects.toBeInstanceOf(ForbiddenError);
    expect(t.slots.findBookedSeatsBySlot).not.toHaveBeenCalled();
  });
});

describe('createStaffSlot: the occupancy of a new slot', () => {
  const create = (t, tableSetId = null) => makeCreateStaffSlot(t)({
    user: employee, date: '2090-07-17', startsAt: '12:00', endsAt: '13:00', tableSetId,
  });

  it('has every seat free and every table at 0, since nothing can be booked yet', async () => {
    const t = setup();
    const slot = await create(t, 3);
    expect(slot).toMatchObject({ slotId: 100, totalSeats: 10, bookedSeats: 0, freeSeats: 10 });
    expect(tablesOf(slot)).toEqual([[1, 0], [2, 0]]);
  });

  it('has no seats for a slot without a table set', async () => {
    expect(await create(setup())).toMatchObject({ tableSet: null, totalSeats: 0, bookedSeats: 0, freeSeats: 0 });
  });

  it('reads no booking at all', async () => {
    const t = setup();
    await create(t, 3);
    expect(t.slots.findBookedSeatsBetween).not.toHaveBeenCalled();
    expect(t.slots.findBookedSeatsBySlot).not.toHaveBeenCalled();
  });
});
