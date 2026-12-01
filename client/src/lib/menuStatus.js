/**
 * LIB: the menu of a time as the pages read it, { status, menu } (MH-11, see hooks/useSlotMenus.js), and what is
 * said when there is none to show. `bookable` is true when the time can be booked.
 */
// The menu that comes with a booking (GET /api/bookings), a text or null, as the pages read a menu.
export const menuState = (menu) => (menu ? { status: 'set', menu } : { status: 'empty', menu: null });

export function menuStatusText(status, bookable) {
  if (status === 'loading') return 'Loading the menu…';
  if (status === 'failed') return 'Something went wrong on our side. Try again in a minute.';
  return bookable ? 'No menu yet for this time. You can still book it.' : 'No menu yet for this time.';
}
