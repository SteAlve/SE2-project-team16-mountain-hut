/**
 * LIB: the texts of "Copy this week" (MH-09, mockup docs/mockups/copy-week), with the word "period" of the page and of
 * the E2E scenarios: a period is the seven days that start on the chosen day (#185).
 * A period is { from, to, slotCount, bookingCount } as GET /api/staff/slots/weeks sends it.
 */
import { formatDay } from './bookingDates.js';

// '1 slot', '3 slots', '1 booking', '2 bookings'.
export const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// 'Mon 30 Nov – Sun 6 Dec'
export const periodLabel = ({ from, to }) => `${formatDay(from)} – ${formatDay(to)}`;

// 'A', 'A and B', 'A, B and C'
const listOf = (items) => (items.length <= 1
  ? items.join('')
  : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

// The line of a period that cannot be replaced, under its days.
export const LOCKED_REASON = 'Has bookings, so it cannot be replaced.';

// On the week line, when the period to copy has no slots: Copy this week is off.
export const NO_SOURCE_SLOTS = 'No slots this week';

// The confirmation of one period with slots: what is deleted, and what replaces it. "It" for a single slot.
export const replaceLine = (period, source) =>
  `has ${count(period.slotCount, 'slot')} and no bookings. ${period.slotCount === 1 ? 'It' : 'They'} will be deleted and replaced by the ${count(source.slotCount, 'slot')} of ${periodLabel(source)}.`;

// The notice after the copy: the period copied and where.
export const copiedNotice = (source, periods) =>
  `Copied ${periodLabel(source)} to ${count(periods.length, 'continuation period')}: ${listOf(periods.map(periodLabel))}.`;

// The alert of a 409: the periods chosen that got a booking meanwhile, by name when the page knows them.
export const bookedMeanwhileAlert = (periods) => (periods.length === 0
  ? 'A selected continuation period now has a booking. Nothing was copied.'
  : `${listOf(periods.map(periodLabel))} now ${periods.length === 1 ? 'has' : 'have'} a booking. Nothing was copied.`);
