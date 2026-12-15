/**
 * LIB: the rules and the texts of "Active hikes" (story MH-21, mockup docs/mockups/active-hikes).
 * The server decides which hikes are active and their order: the client only shows them.
 * Times are 'YYYY-MM-DDTHH:MM' in the hut's time, as the API speaks them.
 */
import { formatDay } from './bookingDates.js';
import { hutMoment } from './changeBooking.js';
import { identifiedCount, isPartySizeKnown, peopleLabel } from './hikeParty.js';
import { hikerName as personName } from './hikers.js';

// The list refreshes by itself every 5 minutes (team decision of the mockup).
export const REFRESH_MS = 5 * 60 * 1000;

export function activePartyCount(hikes) {
  const people = hikes.reduce((count, hike) => count + (hike.partySize ?? identifiedCount(hike)), 0);
  const lowerBound = !hikes.every(isPartySizeKnown);
  return `${hikes.length} ${hikes.length === 1 ? 'hike' : 'hikes'} · ${lowerBound ? 'at least ' : ''}${peopleLabel(people)}`;
}

// 'Updated 14:20': the time of the last update, in the hut's time.
export const updatedLine = (date) => `Updated ${hutMoment(date).slice(11, 16)}`;

// The expected return of the card: the time ('15:30') and under it the day ('Sat 17 Jul').
export const returnParts = ({ returnAt }) => ({ time: returnAt.slice(11, 16), day: formatDay(returnAt.slice(0, 10)) });

// 'Luca Bianchi'.
export const hikerName = ({ hiker }) => personName(hiker);
