// MH-12 Monitor occupancy: the booked and free seats of a slot and of its tables.
import { describe, expect, it } from 'vitest';
import { bookedSeatsBySlot, describeStaffSlot, describeTableSet } from '../../src/domain/tableSets.js';
import { toStaffSlotDto, toTableSetDto } from '../../src/dto/staff.js';

const lunch = describeTableSet({
  tableSetId: 3,
  name: 'Lunch',
  tables: [{ tableNumber: 2, capacity: 4 }, { tableNumber: 1, capacity: 6 }],
});
const row = { slotId: 12, serviceDate: '2026-12-10', startsAt: '12:00:00', endsAt: '13:00:00' };
const booked = (entries) => new Map(entries);

describe('describeStaffSlot with the booked seats', () => {
  it('has every seat free when nothing is booked', () => {
    const slot = describeStaffSlot(row, lunch);
    expect(slot).toMatchObject({ totalSeats: 10, bookedSeats: 0, freeSeats: 10 });
    expect(slot.tableSet.tables).toEqual([
      { tableNumber: 1, capacity: 6, bookedSeats: 0 },
      { tableNumber: 2, capacity: 4, bookedSeats: 0 },
    ]);
  });

  it('gives each table its booked seats and adds them up for the slot', () => {
    const slot = describeStaffSlot(row, lunch, booked([[1, 5], [2, 2]]));
    expect(slot).toMatchObject({ totalSeats: 10, bookedSeats: 7, freeSeats: 3 });
    expect(slot.tableSet.tables.map((table) => table.bookedSeats)).toEqual([5, 2]);
  });

  it('counts 0 for a table that is not in the booked seats', () => {
    const slot = describeStaffSlot(row, lunch, booked([[2, 4]]));
    expect(slot.tableSet.tables).toEqual([
      { tableNumber: 1, capacity: 6, bookedSeats: 0 },
      { tableNumber: 2, capacity: 4, bookedSeats: 4 },
    ]);
    expect(slot).toMatchObject({ bookedSeats: 4, freeSeats: 6 });
  });

  it('has no free seat when every table is full', () => {
    expect(describeStaffSlot(row, lunch, booked([[1, 6], [2, 4]]))).toMatchObject({ bookedSeats: 10, freeSeats: 0 });
  });

  it('has 0 seats, 0 booked and 0 free without a table set', () => {
    expect(describeStaffSlot(row, null, booked([[1, 3]]))).toMatchObject({
      tableSet: null, totalSeats: 0, bookedSeats: 0, freeSeats: 0,
    });
  });

  it('does not change the table set, which is shared by other slots', () => {
    const before = structuredClone(lunch);
    const first = describeStaffSlot(row, lunch, booked([[1, 6]]));
    const second = describeStaffSlot({ ...row, slotId: 13 }, lunch);

    expect(lunch).toEqual(before);
    expect(first.tableSet.tables[0].bookedSeats).toBe(6);
    expect(second.tableSet.tables[0].bookedSeats).toBe(0);
  });
});

describe('bookedSeatsBySlot', () => {
  it('groups the rows of the dao by slot and by table number', () => {
    const bySlot = bookedSeatsBySlot([
      { slotId: 1, tableNumber: 1, bookedSeats: 3 },
      { slotId: 1, tableNumber: 2, bookedSeats: 2 },
      { slotId: 2, tableNumber: 1, bookedSeats: 4 },
    ]);
    expect([...bySlot.keys()]).toEqual([1, 2]);
    expect(bySlot.get(1)).toEqual(booked([[1, 3], [2, 2]]));
    expect(bySlot.get(2)).toEqual(booked([[1, 4]]));
    expect(bySlot.get(3)).toBeUndefined();
  });

  it('is empty when nothing is booked', () => {
    expect(bookedSeatsBySlot([]).size).toBe(0);
  });
});

describe('the staff slot DTO with the occupancy', () => {
  it('sends the booked and free seats of the slot and the booked seats of each table', () => {
    const dto = toStaffSlotDto(describeStaffSlot(row, lunch, booked([[1, 5]])));
    expect(dto).toEqual({
      slotId: 12,
      date: '2026-12-10',
      startsAt: '12:00',
      endsAt: '13:00',
      tableSet: {
        tableSetId: 3,
        name: 'Lunch',
        tables: [{ tableNumber: 1, capacity: 6, bookedSeats: 5 }, { tableNumber: 2, capacity: 4, bookedSeats: 0 }],
        totalSeats: 10,
      },
      totalSeats: 10,
      bookedSeats: 5,
      freeSeats: 5,
      menu: null,
    });
  });

  it('keeps the table-sets DTO without booked seats', () => {
    const slot = describeStaffSlot(row, lunch, booked([[1, 5]]));
    expect(toTableSetDto(slot.tableSet).tables).toEqual([{ tableNumber: 1, capacity: 6 }, { tableNumber: 2, capacity: 4 }]);
  });
});
