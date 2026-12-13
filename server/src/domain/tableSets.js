// Table sets: the tables of a slot, each with its number and its seats (capacity).

// The seats of all the tables of a set.
export const totalSeats = (tables) => tables.reduce((sum, table) => sum + table.capacity, 0);

// A table set as the API shows it: with its tables in order of number, and the seats it has.
export const describeTableSet = ({ tableSetId, name, tables }) => ({
  tableSetId,
  name,
  tables: [...tables].sort((a, b) => a.tableNumber - b.tableNumber),
  totalSeats: totalSeats(tables),
});

// MH-12: the table set of a slot, each table with the seats booked on it in that slot. `booked` maps
// a table number to its booked seats; a table that is not in it has none. The set is shared by many
// slots, so a new object is returned.
const withBookedSeats = (tableSet, booked) => ({
  ...tableSet,
  tables: tableSet.tables.map((table) => ({ ...table, bookedSeats: booked.get(table.tableNumber) ?? 0 })),
});

// A slot as the staff sees it (a row of the slot dao). `tableSet` is the described table set, or null
// when the slot has none. `booked` (MH-12) maps a table number to the seats booked on it in this slot.
export const describeStaffSlot = ({ slotId, serviceDate, startsAt, endsAt, menu = null }, tableSet, booked = new Map()) => {
  const slotTableSet = tableSet === null ? null : withBookedSeats(tableSet, booked);
  const seats = slotTableSet === null ? 0 : slotTableSet.totalSeats;
  const bookedSeats = slotTableSet === null ? 0 : slotTableSet.tables.reduce((sum, table) => sum + table.bookedSeats, 0);
  return {
    slotId,
    date: serviceDate,
    startsAt,
    endsAt,
    tableSet: slotTableSet,
    totalSeats: seats,
    bookedSeats,
    freeSeats: seats - bookedSeats,
    menu,
  };
};

// MH-12: the booked seats of the dao ([{ slotId, tableNumber, bookedSeats }]) grouped by slot, as a
// Map from the slot id to a Map from the table number to its booked seats.
export const bookedSeatsBySlot = (rows) => {
  const bySlot = new Map();
  for (const { slotId, tableNumber, bookedSeats } of rows) {
    if (!bySlot.has(slotId)) bySlot.set(slotId, new Map());
    bySlot.get(slotId).set(tableNumber, bookedSeats);
  }
  return bySlot;
};
