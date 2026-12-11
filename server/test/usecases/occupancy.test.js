// MH-12 Monitor occupancy: the staff slot use cases with booked seats, on in-memory daos.
import { describe, expect, it } from 'vitest';
import { makeAssignTableSet } from '../../src/usecases/assignTableSet.js';
import { makeListStaffSlots } from '../../src/usecases/listStaffSlots.js';
import { ForbiddenError } from '../../src/domain/errors.js';

const employee = { id: 1, role: 'EMPLOYEE' };
const warden = { id: 2, role: 'WARDEN' };
const hiker = { id: 3, role: 'HIKER' };

const lunch = { tableSetId: 3, name: 'Lunch', tables: [{ tableNumber: 1, capacity: 6 }, { tableNumber: 2, capacity: 4 }] };
const dinner = { tableSetId: 4, name: 'Dinner', tables: [{ tableNumber: 1, capacity: 8 }] };

const row = (slotId, serviceDate, startsAt, tableSetId = null) => ({ slotId, serviceDate, startsAt, endsAt: '23:00:00', tableSetId });

// `booked` are the rows of the booked seats dao: [{ slotId, tableNumber, bookedSeats }], cancelled
// bookings already left out. `calls` says which booked seats query was used.
function setup({ slots = [], booked = [] } = {}) {
  const calls = [];
  const sets = [lunch, dinner];
  const slotRows = slots.map((slot) => ({ ...slot }));
  const tableSets = {
    findByIds: async (ids) => sets.filter((set) => ids.includes(set.tableSetId)),
    findById: async (id) => sets.find((set) => set.tableSetId === id) ?? null,
  };
  const slotDao = {
    // A copy, as the real dao reads a new row each time.
    findById: async (id) => {
      const slot = slotRows.find((r) => r.slotId === id);
      return slot === undefined ? null : { ...slot };
    },
    findBetween: async (from, to) => slotRows.filter((slot) => slot.serviceDate >= from && slot.serviceDate <= to),
    findBookedSeatsBetween: async (from, to) => {
      calls.push(['between', from, to]);
      const inRange = new Set(slotRows.filter((s) => s.serviceDate >= from && s.serviceDate <= to).map((s) => s.slotId));
      return booked.filter((entry) => inRange.has(entry.slotId));
    },
    findBookedSeatsBySlot: async (slotId) => {
      calls.push(['bySlot', slotId]);
      return booked.filter((entry) => entry.slotId === slotId);
    },
    assignTableSet: async (slotId, tableSetId) => {
      const slot = slotRows.find((r) => r.slotId === slotId);
      if (slot.tableSetId !== null) return false;
      slot.tableSetId = tableSetId;
      return true;
    },
  };
  return { calls, tableSets, slots: slotDao };
}

const list = (t, user = employee, from = '2026-12-10', to = '2026-12-10') => makeListStaffSlots(t)({ user, from, to });
const occupancy = (slot) => [slot.slotId, slot.bookedSeats, slot.freeSeats, slot.tableSet?.tables.map((x) => x.bookedSeats) ?? null];

describe('listStaffSlots with the occupancy', () => {
  it('gives each slot its own booked seats, also when slots share a table set', async () => {
    const t = setup({
      slots: [row(1, '2026-12-10', '12:00:00', 3), row(2, '2026-12-10', '13:00:00', 3), row(3, '2026-12-10', '19:00:00', 4)],
      booked: [
        { slotId: 1, tableNumber: 1, bookedSeats: 6 },
        { slotId: 1, tableNumber: 2, bookedSeats: 1 },
        { slotId: 3, tableNumber: 1, bookedSeats: 8 },
      ],
    });

    expect((await list(t)).map(occupancy)).toEqual([
      [1, 7, 3, [6, 1]],
      [2, 0, 10, [0, 0]],
      [3, 8, 0, [8]],
    ]);
  });

  it('shows a slot without tables with no seats and no booked seats', async () => {
    const t = setup({ slots: [row(1, '2026-12-10', '12:00:00')] });
    expect(await list(t)).toMatchObject([{ tableSet: null, totalSeats: 0, bookedSeats: 0, freeSeats: 0 }]);
  });

  it('reads the booked seats once, for the same days as the slots', async () => {
    const t = setup({ slots: [row(1, '2026-12-10', '12:00:00', 3), row(2, '2026-12-11', '12:00:00', 3)] });
    await list(t, employee, '2026-12-10', '2026-12-11');
    expect(t.calls).toEqual([['between', '2026-12-10', '2026-12-11']]);
  });

  it('shows the same occupancy to the warden', async () => {
    const t = setup({ slots: [row(1, '2026-12-10', '12:00:00', 3)], booked: [{ slotId: 1, tableNumber: 2, bookedSeats: 4 }] });
    expect(await list(t, warden)).toEqual(await list(t, employee));
  });

  it('answers 403 to a hiker without reading the booked seats', async () => {
    const t = setup({ slots: [row(1, '2026-12-10', '12:00:00', 3)] });
    await expect(list(t, hiker)).rejects.toThrow(ForbiddenError);
    expect(t.calls).toEqual([]);
  });
});

describe('assignTableSet with the occupancy', () => {
  const assign = (t, slotId, tableSetId) => makeAssignTableSet(t)({ user: employee, slotId, tableSetId });

  it('answers with the booked seats when the slot already has this set', async () => {
    const t = setup({
      slots: [row(1, '2026-12-10', '12:00:00', 3)],
      booked: [{ slotId: 1, tableNumber: 1, bookedSeats: 2 }, { slotId: 9, tableNumber: 1, bookedSeats: 6 }],
    });

    expect(occupancy(await assign(t, 1, 3))).toEqual([1, 2, 8, [2, 0]]);
    expect(t.calls).toEqual([['bySlot', 1]]);
  });

  it('does not read the booked seats when the slot had no set: it cannot have bookings', async () => {
    const t = setup({ slots: [row(1, '2026-12-10', '12:00:00')] });

    expect(occupancy(await assign(t, 1, 4))).toEqual([1, 0, 8, [0]]);
    expect(t.calls).toEqual([]);
  });
});
