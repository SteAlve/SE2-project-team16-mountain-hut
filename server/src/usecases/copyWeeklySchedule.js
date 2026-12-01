/**
 * Use case: an employee or the warden copies one seven-day schedule into one or more destination
 * intervals (MH-09). Each destination interval contains one or more whole seven-day periods.
 * The DAO performs the copy atomically and checks the destination again while it is locked, so a
 * booking arriving after the request was validated still prevents the replacement.
 * A schedule is copied only into periods that have not started yet (PO, clarification #61): the first day
 * of every destination is after today at the hut, so its 00:00 is still to come. Otherwise nothing is
 * copied (#208).
 *
 * Errors: 403 not staff; 400 invalid or empty source period; 409 the destination has active bookings;
 * 422 WEEK_STARTED a destination period has already started.
 */
import { ConflictError, UnprocessableError, ValidationError } from '../domain/errors.js';
import { requireStaff } from './requireStaff.js';

const INVALID_REQUEST_CODES = new Set([
  'INVALID_WEEK_START',
  'INVALID_DESTINATION_INTERVAL',
  'OVERLAPPING_WEEKS',
  'EMPTY_SOURCE_WEEK',
]);

export const makeCopyWeeklySchedule = ({ slots, clock, hutTimeZone }) => async ({
  user,
  sourceStart,
  destinationIntervals,
}) => {
  requireStaff(user);

  // The days are 'YYYY-MM-DD' (dto/fields.js requireDate), so they compare as text.
  const today = clock.today(hutTimeZone);
  if (destinationIntervals.some((interval) => interval?.from <= today)) {
    throw new UnprocessableError('A schedule can be copied only into periods that have not started yet.', {
      code: 'WEEK_STARTED',
    });
  }

  try {
    return await slots.copyScheduleIntervals({ sourceStart, destinationIntervals });
  } catch (error) {
    if (INVALID_REQUEST_CODES.has(error.code)) {
      throw new ValidationError(error.message, { code: error.code });
    }
    if (error.code === 'WEEK_HAS_BOOKINGS') {
      throw new ConflictError(error.message, { code: error.code });
    }
    throw error;
  }
};
