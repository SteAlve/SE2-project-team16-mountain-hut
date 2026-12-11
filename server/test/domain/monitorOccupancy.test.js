// MH-12 Monitor occupancy: the booked and free seats of a slot and of each of its tables, as the domain
// builds them and as the staff slot DTO sends them.
import { describe, expect, it } from 'vitest';
import { bookedSeatsBySlot, describeStaffSlot, describeTableSet } from '../../src/domain/tableSets.js';
import { toStaffSlotDto, toTableSetDto } from '../../src/dto/staff.js';

// The table set of the slots below: tables 1 (6 seats) and 2 (4 seats), 10 seats in all.
const lunch = describeTableSet({
  tableSetId: 3,
  name: 'Lunch',
  tables: [{ tableNumber: 2, capacity: 4 }, { tableNumber: 1, capacity: 6 }],
});
const slotRow = { slotId: 12, serviceDate: '2090-07-17', startsAt: '12:00:00', endsAt: '13:00:00', tableSetId: 3 };
const booked = (entries) => new Map(entries);

describe('bookedSeatsBySlot', () => {
  it('is empty when nothing is booked', () => {
    expect(bookedSeatsBySlot([]).size).toBe(0);
  });

  it('groups the booked seats of each table by slot', () => {
    const bySlot = bookedSeatsBySlot([
      { slotId: 1, tableNumber: 1, bookedSeats: 4 },
      { slotId: 1, tableNumber: 2, bookedSeats: 2 },
      { slotId: 2, tableNumber: 1, bookedSeats: 6 },
    ]);
    expect(bySlot.get(1)).toEqual(booked([[1, 4], [2, 2]]));
    expect(bySlot.get(2)).toEqual(booked([[1, 6]]));
  });

  it('keeps two slots apart even when their tables have the same numbers', () => {
    const bySlot = bookedSeatsBySlot([
      { slotId: 1, tableNumber: 1, bookedSeats: 3 },
      { slotId: 2, tableNumber: 1, bookedSeats: 5 },
    ]);
    expect(bySlot.get(1).get(1)).toBe(3);
    expect(bySlot.get(2).get(1)).toBe(5);
  });

  it('has no entry for a slot without bookings', () => {
    expect(bookedSeatsBySlot([{ slotId: 1, tableNumber: 1, bookedSeats: 2 }]).get(9)).toBeUndefined();
  });
});

describe('describeStaffSlot: the occupancy of a slot', () => {
  it('has every seat free and every table at 0 when there are no bookings', () => {
    const slot = describeStaffSlot(slotRow, lunch);
    expect(slot).toMatchObject({ totalSeats: 10, bookedSeats: 0, freeSeats: 10 });
    expect(slot.tableSet.tables).toEqual([
      { tableNumber: 1, capacity: 6, bookedSeats: 0 },
      { tableNumber: 2, capacity: 4, bookedSeats: 0 },
    ]);
  });

  it('adds up the seats booked on the tables and leaves the rest free', () => {
    const slot = describeStaffSlot(slotRow, lunch, booked([[1, 4], [2, 1]]));
    expect(slot).toMatchObject({ totalSeats: 10, bookedSeats: 5, freeSeats: 5 });
    expect(slot.tableSet.tables.map((table) => [table.tableNumber, table.bookedSeats])).toEqual([[1, 4], [2, 1]]);
  });

  it('gives 0 to a table that has no booking', () => {
    const slot = describeStaffSlot(slotRow, lunch, booked([[2, 3]]));
    expect(slot.tableSet.tables.map((table) => table.bookedSeats)).toEqual([0, 3]);
    expect(slot).toMatchObject({ bookedSeats: 3, freeSeats: 7 });
  });

  it('has no free seat when every table is full', () => {
    expect(describeStaffSlot(slotRow, lunch, booked([[1, 6], [2, 4]]))).toMatchObject({
      totalSeats: 10, bookedSeats: 10, freeSeats: 0,
    });
  });

  it('keeps the booked and the free seats equal to the total, whatever is booked', () => {
    for (const entries of [[], [[1, 1]], [[1, 6]], [[2, 4]], [[1, 5], [2, 4]], [[1, 6], [2, 4]]]) {
      const { totalSeats, bookedSeats, freeSeats } = describeStaffSlot(slotRow, lunch, booked(entries));
      expect(bookedSeats + freeSeats).toBe(totalSeats);
    }
  });

  it('ignores the bookings of a table that the set does not have', () => {
    const slot = describeStaffSlot(slotRow, lunch, booked([[7, 5]]));
    expect(slot).toMatchObject({ bookedSeats: 0, freeSeats: 10 });
  });

  it('has no seats at all when the slot has no table set, also if bookings are given', () => {
    expect(describeStaffSlot({ ...slotRow, tableSetId: null }, null, booked([[1, 4]]))).toMatchObject({
      tableSet: null, totalSeats: 0, bookedSeats: 0, freeSeats: 0,
    });
  });

  it('keeps the order and the capacity of the tables, and the rest of the slot', () => {
    const slot = describeStaffSlot({ ...slotRow, menu: 'Soup' }, lunch, booked([[1, 2]]));
    expect(slot.tableSet.tables.map((table) => [table.tableNumber, table.capacity])).toEqual([[1, 6], [2, 4]]);
    expect(slot).toMatchObject({ slotId: 12, date: '2090-07-17', startsAt: '12:00:00', endsAt: '13:00:00', menu: 'Soup' });
  });

  it('does not change the table set, which many slots share', () => {
    const first = describeStaffSlot(slotRow, lunch, booked([[1, 6]]));
    const second = describeStaffSlot({ ...slotRow, slotId: 13 }, lunch, booked([[2, 1]]));
    expect(first.tableSet).not.toBe(lunch);
    expect(first.tableSet.tables.map((table) => table.bookedSeats)).toEqual([6, 0]);
    expect(second.tableSet.tables.map((table) => table.bookedSeats)).toEqual([0, 1]);
    // The set that was given has no booked seats on its tables: they belong to the slot.
    expect(lunch.tables.every((table) => !('bookedSeats' in table))).toBe(true);
  });
});

describe('toStaffSlotDto: what the staff receives', () => {
  it('sends the seats of the slot and the booked seats of each table', () => {
    const slot = describeStaffSlot(slotRow, lunch, booked([[1, 4], [2, 1]]));
    expect(toStaffSlotDto(slot)).toEqual({
      slotId: 12,
      date: '2090-07-17',
      startsAt: '12:00',
      endsAt: '13:00',
      tableSet: {
        tableSetId: 3,
        name: 'Lunch',
        tables: [
          { tableNumber: 1, capacity: 6, bookedSeats: 4 },
          { tableNumber: 2, capacity: 4, bookedSeats: 1 },
        ],
        totalSeats: 10,
      },
      totalSeats: 10,
      bookedSeats: 5,
      freeSeats: 5,
      menu: null,
    });
  });

  it('sends no table set and no seats for a slot that has none', () => {
    expect(toStaffSlotDto(describeStaffSlot({ ...slotRow, tableSetId: null }, null))).toMatchObject({
      tableSet: null, totalSeats: 0, bookedSeats: 0, freeSeats: 0,
    });
  });

  it('keeps the booked seats out of the table sets of the table set endpoints, which have no slot', () => {
    const withBookings = { ...lunch, tables: lunch.tables.map((table) => ({ ...table, bookedSeats: 2 })) };
    expect(toTableSetDto(withBookings)).toEqual({
      tableSetId: 3,
      name: 'Lunch',
      tables: [{ tableNumber: 1, capacity: 6 }, { tableNumber: 2, capacity: 4 }],
      totalSeats: 10,
    });
  });
});
