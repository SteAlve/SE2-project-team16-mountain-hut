/**
 * LIB: what is said of a time when there is no menu to show (MH-11). `status` is the one of
 * hooks/useSlotMenus.js; `bookable` is true when the time can be booked.
 */
export function menuStatusText(status, bookable) {
  if (status === 'loading') return 'Loading the menu…';
  if (status === 'failed') return 'Something went wrong on our side. Try again in a minute.';
  return bookable ? 'No menu yet for this time. You can still book it.' : 'No menu yet for this time.';
}
