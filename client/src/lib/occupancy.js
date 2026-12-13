/**
 * LIB: the occupancy of a slot and of its tables on Slots & tables (story MH-12, mockup
 * docs/mockups/occupancy, "Fields and rules"). The server gives the booked seats of each table of
 * the slot and of the whole slot (StaffSlot of docs/openapi.json).
 */

export const FREE = 'free';
export const PARTIAL = 'partial';
export const FULL = 'full';

// Free: nothing booked. Full: nothing free. Partial: anything in between. A slot takes its state
// from its totals, so one full table and the others empty make it partial.
export function occupancyState(booked, seats) {
  if (booked <= 0) return FREE;
  if (booked >= seats) return FULL;
  return PARTIAL;
}

// '16/20': booked seats out of the seats.
export const bookedOf = (booked, seats) => `${booked}/${seats}`;

// '4 free', or 'full' when no seat is free.
export const freeLabel = (free) => (free > 0 ? `${free} free` : 'full');

// For screen readers: '3 of 4 seats booked'.
export const bookedLabel = (booked, seats) => `${booked} of ${seats} ${seats === 1 ? 'seat' : 'seats'} booked`;
