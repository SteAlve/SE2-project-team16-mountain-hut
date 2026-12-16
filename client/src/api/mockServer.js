/**
 * API (dev only): a fake server in memory, used by `npm run dev:mock` instead of the Express server.
 * It answers like docs/openapi.json, so the pages can be checked without the backend.
 * It is never part of the production build (request.js imports it only in mock mode).
 *
 * The data is built from today (the next 60 days), so every case of the booking page is always there:
 *   today            12:00 and 13:00 are closed once less than 2 hours are left
 *   today + 1        19:00 has 2 free seats; 20:00 always answers 409 NO_SEATS (the seats were just taken)
 *   today + 2        no slots (the hut is closed)
 *   today + 3        12:00 answers 422 on booking (the booking closed meanwhile);
 *                    13:00 answers 409 TABLES_CHANGED the first time (someone took a table)
 *   other days       plenty of seats, a party is split over tables when no table is big enough
 *
 * My bookings (MH-06): the hiker starts with three bookings, and GET /bookings lists them with canChange and
 * changeableUntil (48 hours before the meal). PATCH /bookings/:id changes one like the server: only what is sent
 * changes, the party is seated again with its own seats counted as free, the 48 hours count for the booking and
 * for the new time (422), and
 *   today + 1        the first booking: past the 48 hours, so Edit is faded
 *   today + 8, 20:00 the first change to this time answers 409 BOOKING_CHANGED (changed at the same moment)
 * DELETE /bookings/:id cancels one (MH-08) at any time: its seats are free again and it leaves the list; a booking
 * already cancelled answers 422.
 *
 * My hikes (MH-20): the hiker starts with two hikes (today + 14 and today + 24). POST /hikes checks the data like the
 * server (400, also a departure before the current minute), and answers 409 HIKE_OVERLAP, with the hike in the way, when the times cross another hike of the hiker
 * (one that starts when the other ends is fine). GET /hikes lists them in order of departure.
 *
 * The menus of the times (MH-11): a short lunch at 12:00, a lunch at 13:00 that is cut on a phone, a long dinner at
 * 19:00 and none at 20:00.
 *
 * Logged in as a hiker at start. "Log out" makes you a guest (booking then answers 401) until
 * POST /auth/login or a reload. Bookings take the seats until the page is reloaded.
 */
import { isObject, mockPartyCapacityError, mockPartyHikerError, parseMockHikeParty, PARTY_FIELDS } from './mockHikeParty.js';

const DELAY_MS = 400;
const DAYS = 60;

const MEALS = [
  { startsAt: '12:00', endsAt: '13:00' },
  { startsAt: '13:00', endsAt: '14:00' },
  { startsAt: '19:00', endsAt: '20:00' },
  { startsAt: '20:00', endsAt: '21:00' },
];
const MENUS = [
  '**Quick lunch**\n- Canederli in broth\n- Cheese board with mountain honey\n- Blueberry tart',
  '**Lunch**\n- Barley soup with speck\n- Polenta with venison stew\n- Apple strudel',
  [
    '**Dinner – three courses**',
    '- Starters',
    '  - Canederli in broth',
    '  - Barley soup with speck and leeks',
    '- Main courses',
    '  - Roast pork with potatoes and red cabbage',
    '  - Polenta with porcini mushrooms *(vegetarian)*',
    '  - Pizzoccheri with cabbage and cheese',
    '- Desserts',
    '  - Blueberry tart',
    '  - Apple strudel with vanilla cream',
    '*Coffee and herbal tea included. Ask the staff about allergens.*',
  ].join('\n'),
  null,
];
const LAYOUTS = [[2, 2, 4, 4, 6], [2, 3, 4, 6, 8], [4, 6, 6, 8]];

const HIKER = {
  id: 1,
  firstName: 'Anna',
  lastName: 'Rossi',
  email: 'anna.rossi@example.com',
  phone: '+39 333 123 4567',
  role: 'HIKER',
};

const OTHER_HIKER = { id: 2, firstName: 'Luca', lastName: 'Bianchi', email: 'luca.bianchi@example.com', phone: '+39 333 7654321', role: 'HIKER' };
const EMPLOYEE = { id: 3, firstName: 'Anna', lastName: 'Ferri', email: 'employee@example.com', phone: null, role: 'EMPLOYEE' };
const WARDEN = { id: 4, firstName: 'Paolo', lastName: 'Greco', email: 'warden@example.com', phone: null, role: 'WARDEN' };
const accounts = new Map([HIKER, OTHER_HIKER, EMPLOYEE, WARDEN].map((person) => [person.email, person]));
const hikeContacts = new Map([HIKER, OTHER_HIKER].map((person) => [person.id, person]));
let nextAccountId = 5;

const pad = (n) => String(n).padStart(2, '0');
const toDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const nextDays = (count) => {
  const today = new Date();
  return Array.from({ length: count }, (_, i) => toDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() + i)));
};
// Booking closes 2 hours before the meal.
const closingTime = (date, startsAt) => {
  const [y, m, d] = date.split('-').map(Number);
  const [h, min] = startsAt.split(':').map(Number);
  return new Date(y, m - 1, d, h - 2, min);
};
const isClosed = (date, startsAt) => Date.now() > closingTime(date, startsAt).getTime();

// The slots of the next days: [{ slotId, date, startsAt, endsAt, offset, meal, tables: [{ tableNumber, free }] }].
const SLOTS = nextDays(DAYS).flatMap((date, offset) =>
  offset === 2
    ? []
    : MEALS.map((meal, i) => ({
        slotId: offset * MEALS.length + i + 1,
        date,
        ...meal,
        offset,
        meal: i,
        tables: (offset === 1 && i === 2 ? [2] : LAYOUTS[(offset + i) % LAYOUTS.length])
          .map((free, t) => ({ tableNumber: t + 1, free })),
      })),
);

let user = HIKER;
let nextBookingId = 1;
let tablesChangedOnce = false;
const booked = new Set(); // 'userId#slotId'
let bookingChangedOnce = false;

// The bookings of the hiker: { id, userId, slotId, partySize, tables, requirements, cancelled }.
const bookings = [];

const freeSeats = (slot) => slot.tables.reduce((sum, t) => sum + t.free, 0);
const isSlot = (slot, offset, meal) => slot.offset === offset && slot.meal === meal;

const toSlotDto = (slot) => {
  const closes = closingTime(slot.date, slot.startsAt);
  return {
    slotId: slot.slotId,
    date: slot.date,
    startsAt: slot.startsAt,
    endsAt: slot.endsAt,
    freeSeats: freeSeats(slot),
    bookingOpen: !isClosed(slot.date, slot.startsAt),
    bookingClosesAt: `${toDay(closes)}T${pad(closes.getHours())}:${pad(closes.getMinutes())}`,
  };
};

// Simpler than the server, enough to try the page: the smallest table that fits, otherwise the
// biggest tables first. [{ tableNumber, seats }] sorted by table, or null.
function seat(slot, partySize) {
  const free = slot.tables.filter((t) => t.free > 0);
  const single = free.filter((t) => t.free >= partySize).sort((a, b) => a.free - b.free)[0];
  if (single) return [{ tableNumber: single.tableNumber, seats: partySize }];
  let left = partySize;
  const tables = [];
  for (const t of [...free].sort((a, b) => b.free - a.free)) {
    if (left === 0) break;
    const seats = Math.min(t.free, left);
    tables.push({ tableNumber: t.tableNumber, seats });
    left -= seats;
  }
  return left > 0 ? null : tables.sort((a, b) => a.tableNumber - b.tableNumber);
}

const sameTables = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// MH-06: a change is admitted until 48 hours before the meal, and the new meal must start 48 hours from now.
const NOTICE_MS = 48 * 60 * 60 * 1000;
const startOf = (date, startsAt) => {
  const [y, m, d] = date.split('-').map(Number);
  const [h, min] = startsAt.split(':').map(Number);
  return new Date(y, m - 1, d, h, min);
};
const changeDeadline = (slot) => new Date(startOf(slot.date, slot.startsAt).getTime() - NOTICE_MS);
const toMoment = (date) => `${toDay(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
const closedChanges = () => fail(422, 'UnprocessableError', 'Bookings can be changed until 48 hours before the meal');

// The dietary needs of a booking (MH-05), saved as the server does: one per guest, at most one per
// person, texts trimmed (null when not sent), hasAllergies worked out. null when they are wrong.
const text = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);
function toRequirements(requirements = [], partySize) {
  if (!Array.isArray(requirements) || requirements.length > partySize) return null;
  const saved = requirements.map((r) => ({
    diets: r?.diets ?? [],
    otherDiet: text(r?.otherDiet),
    allergies: r?.allergies ?? [],
    otherAllergy: text(r?.otherAllergy),
    otherRequests: text(r?.otherRequests),
  }));
  const empty = (r) => !r.diets.length && !r.allergies.length && !r.otherDiet && !r.otherAllergy && !r.otherRequests;
  if (saved.some(empty)) return null;
  return saved.map((r) => ({ ...r, hasAllergies: r.allergies.length > 0 || r.otherAllergy !== null }));
}

// The three bookings the hiker starts with (MH-06): one past the 48 hours, two that can be changed.
function seedBookings() {
  const need = (diets, allergies) => ({ diets, otherDiet: null, allergies, otherAllergy: null, otherRequests: null, hasAllergies: allergies.length > 0 });
  [
    { offset: 1, meal: 0, partySize: 2, requirements: [] },
    { offset: 5, meal: 1, partySize: 4, requirements: [need(['VEGAN'], ['PEANUTS']), need([], ['SHELLFISH'])] },
    { offset: 9, meal: 2, partySize: 6, requirements: [need(['VEGETARIAN'], ['SHELLFISH', 'PEANUTS', 'GLUTEN']), need(['LACTOSE_FREE'], []), need(['VEGAN'], [])] },
  ].forEach(({ offset, meal, partySize, requirements }) => {
    const slot = SLOTS.find((s) => isSlot(s, offset, meal));
    const tables = seat(slot, partySize);
    tables.forEach(({ tableNumber, seats }) => { slot.tables.find((t) => t.tableNumber === tableNumber).free -= seats; });
    bookings.push({ id: nextBookingId++, userId: HIKER.id, slotId: slot.slotId, partySize, tables, requirements });
    booked.add(`${HIKER.id}#${slot.slotId}`);
  });
}
seedBookings();

const toMyBooking = (b) => {
  const slot = SLOTS.find((s) => s.slotId === b.slotId);
  return {
    id: b.id,
    slotId: b.slotId,
    date: slot.date,
    startsAt: slot.startsAt,
    endsAt: slot.endsAt,
    partySize: b.partySize,
    tables: b.tables,
    requirements: b.requirements,
    menu: MENUS[slot.meal],
  };
};

const slotOf = (b) => SLOTS.find((s) => s.slotId === b.slotId);
const giveSeats = (b, sign) =>
  b.tables.forEach(({ tableNumber, seats }) => { slotOf(b).tables.find((t) => t.tableNumber === tableNumber).free += sign * seats; });

// DELETE /bookings/:id, like the server (docs/openapi.json, cancelBooking): no time limit.
function cancelMyBooking(id) {
  if (!user) return fail(401, 'UnauthorizedError', 'Authentication required');
  if (user.role !== 'HIKER') return fail(403, 'ForbiddenError', 'Only hikers can cancel bookings');
  const booking = bookings.find((b) => b.id === id && b.userId === user.id);
  if (!booking) return fail(404, 'NotFoundError', `Booking ${id} not found`);
  if (booking.cancelled) return fail(422, 'UnprocessableError', 'This booking was already cancelled');
  booking.cancelled = true;
  giveSeats(booking, +1);
  booked.delete(`${user.id}#${booking.slotId}`);
  return json(204, null);
}

// PATCH /bookings/:id, like the server (docs/openapi.json, changeBooking).
function changeMyBooking(id, body) {
  if (!user) return fail(401, 'UnauthorizedError', 'Authentication required');
  if (user.role !== 'HIKER') return fail(403, 'ForbiddenError', 'Only hikers can change bookings');
  const booking = bookings.find((b) => b.id === id && b.userId === user.id);
  if (!booking) return fail(404, 'NotFoundError', `Booking ${id} not found`);
  if (booking.cancelled) return fail(422, 'UnprocessableError', 'This booking was cancelled');
  const keys = Object.keys(body ?? {});
  if (keys.length === 0) return fail(400, 'ValidationError', 'Send at least one of slotId, partySize and requirements');
  if (keys.some((k) => !['slotId', 'partySize', 'requirements'].includes(k))) {
    return fail(400, 'ValidationError', `Unknown field: ${keys.find((k) => !['slotId', 'partySize', 'requirements'].includes(k))}`);
  }
  if (body.partySize !== undefined && !(Number.isInteger(body.partySize) && body.partySize >= 1)) {
    return fail(400, 'ValidationError', 'partySize must be a positive integer');
  }

  const current = slotOf(booking);
  if (Date.now() > changeDeadline(current).getTime()) return closedChanges();
  const target = body.slotId === undefined ? current : SLOTS.find((s) => s.slotId === body.slotId);
  if (!target) return fail(404, 'NotFoundError', `Slot ${body.slotId} not found`);
  if (target !== current && startOf(target.date, target.startsAt).getTime() - Date.now() < NOTICE_MS) return closedChanges();
  if (target !== current && booked.has(`${user.id}#${target.slotId}`)) {
    return fail(422, 'UnprocessableError', 'You already have a booking for this slot');
  }

  const partySize = body.partySize ?? booking.partySize;
  let requirements = booking.requirements;
  if (body.requirements !== undefined) {
    if (!Array.isArray(body.requirements)) return fail(400, 'ValidationError', 'requirements must be a list');
    if (body.requirements.length > partySize) {
      return fail(422, 'UnprocessableError', 'There can be at most one requirement per person of the party');
    }
    requirements = toRequirements(body.requirements, partySize);
    if (!requirements) return fail(400, 'ValidationError', 'Invalid requirements');
  } else if (requirements.length > partySize) {
    return fail(422, 'UnprocessableError', 'There can be at most one requirement per person of the party');
  }

  let tables = booking.tables;
  if (target !== current || partySize !== booking.partySize) {
    if (isSlot(target, 8, 3) && !bookingChangedOnce) {
      bookingChangedOnce = true;
      return fail(409, 'ConflictError', 'The booking was changed in the meantime: reload it and try again', 'BOOKING_CHANGED');
    }
    // The seats of the booking count as free, so it can keep them.
    giveSeats(booking, +1);
    const proposed = seat(target, partySize);
    if (!proposed) {
      giveSeats(booking, -1);
      return noSeats();
    }
    proposed.forEach(({ tableNumber, seats }) => { target.tables.find((t) => t.tableNumber === tableNumber).free -= seats; });
    booked.delete(`${user.id}#${current.slotId}`);
    booked.add(`${user.id}#${target.slotId}`);
    tables = proposed;
  }

  Object.assign(booking, { slotId: target.slotId, partySize, tables, requirements });
  return json(200, toMyBooking(booking));
}

const json = (status, body) =>
  new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
const fail = (status, error, message, code) => json(status, { error, message, ...(code && { code }) });
const noSeats = () => fail(409, 'ConflictError', 'Not enough free seats', 'NO_SEATS');

// The checks the seating preview and the booking share: null when the slot can be booked.
function checkOpen(slot, slotId) {
  if (!slot) return fail(404, 'NotFoundError', `Slot ${slotId} not found`);
  if (isClosed(slot.date, slot.startsAt)) {
    return fail(422, 'UnprocessableError', 'Bookings close two hours before the meal');
  }
  return null;
}

// The mock stores the complete hike and its party in memory, keyed to its registering hiker.
const hikes = [];
let nextHikeId = 1;
const MOMENT = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/;
const HIKE_FIELDS = ['start', 'destination', 'route', 'passagePoints', 'departureAt', 'returnAt', ...PARTY_FIELDS];
const MINUTE_MS = 60_000;
const hikeClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: import.meta.env?.VITE_HUT_TIME_ZONE ?? 'Europe/Rome',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
});
const localHikeTime = (date) => hikeClock.format(date).replace(' ', 'T');
const hikeMoment = (date) => localHikeTime(date).slice(0, 16);
const wallMillis = (date) => Date.parse(`${localHikeTime(date)}Z`);

const validHikeMoment = (value) => {
  if (typeof value !== 'string' || !MOMENT.test(value)) return false;
  const date = new Date(`${value}Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 16) === value;
};

function hikeInstant(moment) {
  const wall = Date.parse(`${moment}Z`);
  const first = wall * 2 - wallMillis(new Date(wall));
  return first + wall - wallMillis(new Date(first));
}

const demoMember = { firstName: 'Marco', lastName: 'Bianchi', phone: null };
for (const [offset, destination, route, passagePoints, from, to, partySize, partyMembers] of [
  [14, 'Lago Chiaretto', 'Via the Chiaretto lake', ['Viso Mozzo'], '08:00', '16:30', 4, [demoMember]],
  [24, 'Cima Rossa', 'Normal route, same way back', ['Bivacco Nord'], '06:30', '15:00', null, []],
]) {
  const day = hikeMoment(new Date(Date.now() + offset * 24 * 60 * MINUTE_MS)).slice(0, 10);
  hikes.push({ id: nextHikeId++, userId: HIKER.id, start: null, destination, route, passagePoints,
    departureAt: `${day}T${from}`, returnAt: `${day}T${to}`, partySize, partyMembers });
}
hikes.push({
  id: nextHikeId++, userId: OTHER_HIKER.id, start: null, destination: 'Passo Alpe Lunga', route: 'Via the ridge',
  passagePoints: ['Colle Basso'], departureAt: hikeMoment(new Date(Date.now() - 3 * 60 * MINUTE_MS)),
  returnAt: hikeMoment(new Date(Date.now() + 2 * 60 * MINUTE_MS)), partySize: null, partyMembers: [demoMember],
});

const toHike = ({ userId: _userId, finishedAt = null, ...hike }, now) => ({
  ...hike, finishedAt,
  status: finishedAt
    ? (hikeInstant(finishedAt) < hikeInstant(hike.departureAt) ? 'CANCELLED' : 'COMPLETED')
    : (now < hikeInstant(hike.departureAt) ? 'PLANNED' : 'IN_PROGRESS'),
});

function finishMyHike(id) {
  if (!user) return fail(401, 'UnauthorizedError', 'Authentication required');
  if (user.role !== 'HIKER') return fail(403, 'ForbiddenError', 'Only hikers can finish a hike');
  const hike = hikes.find((item) => item.userId === user.id && item.id === id);
  if (!hike) return fail(404, 'NotFoundError', 'Hike not found');
  const now = Date.now();
  if (hike.finishedAt) return json(409, {
    error: 'ConflictError', code: 'HIKE_ALREADY_FINISHED',
    message: 'Hike already finished', details: { hike: toHike(hike, now) },
  });
  hike.finishedAt = hikeMoment(new Date(now));
  return json(200, toHike(hike, now));
}

const needText = (value, name, max, singleLine = false) => {
  if (typeof value !== 'string' || value.trim() === '') return `${name} is required`;
  if (singleLine && /[\r\n]/.test(value.trim())) return `${name} must be on one line`;
  return value.trim().length > max ? `${name} must have at most ${max} characters` : null;
};

// POST /hikes, like the server (docs/openapi.json, registerHike).
function registerMyHike(body) {
  if (!user) return fail(401, 'UnauthorizedError', 'Authentication required');
  if (!isObject(body)) return fail(400, 'ValidationError', 'Request body must be a JSON object');
  const unknown = Object.keys(body).find((key) => !HIKE_FIELDS.includes(key));
  if (unknown) return fail(400, 'ValidationError', `Unknown field: ${unknown}`);
  const { start = null, destination, route, departureAt, returnAt } = body;
  const passagePoints = body.passagePoints ?? [];
  const wrong =
    needText(destination, 'destination', 100, true) ??
    needText(route, 'route', 500) ??
    (!Array.isArray(passagePoints) || passagePoints.length > 100 || passagePoints.some((p) => needText(p, 'passagePoints', 100, true))
      ? 'passagePoints must be a list of at most 100 short lines'
      : null) ??
    (!validHikeMoment(departureAt) ? 'departureAt must be YYYY-MM-DDTHH:MM' : null) ??
    (!validHikeMoment(returnAt) ? 'returnAt must be YYYY-MM-DDTHH:MM' : null);
  if (wrong) return fail(400, 'ValidationError', wrong);
  const { party, error } = parseMockHikeParty(body);
  if (error) return fail(400, 'ValidationError', error);

  // The backend checks the request fields before applying the registration rules.
  if (user.role !== 'HIKER') return fail(403, 'ForbiddenError', 'Only hikers can register a hike');
  if (start !== null) return fail(400, 'ValidationError', 'start must be null (the hut)');
  const now = Date.now();
  const departure = hikeInstant(departureAt);
  const back = hikeInstant(returnAt);
  if (departure < Math.floor(now / MINUTE_MS) * MINUTE_MS) return fail(400, 'ValidationError', 'The departure cannot be in the past', 'DEPARTURE_IN_PAST');
  if (back <= departure) return fail(400, 'ValidationError', 'The return must be after the departure');
  const capacityError = mockPartyCapacityError(party);
  if (capacityError) return fail(400, 'ValidationError', capacityError);
  const hikerError = mockPartyHikerError(party, user);
  if (hikerError) return fail(400, 'ValidationError', hikerError);

  const other = hikes.find((h) => {
    if (h.userId !== user.id) return false;
    const from = hikeInstant(h.departureAt);
    const end = Math.min(hikeInstant(h.returnAt), h.finishedAt ? hikeInstant(h.finishedAt) : Infinity);
    return from < end && departure < end && from < back;
  });
  if (other) {
    const range = `from ${other.departureAt} to ${other.returnAt}`;
    return json(409, {
      error: 'ConflictError',
      code: 'HIKE_OVERLAP',
      message: `The times overlap your hike to ${other.destination}, ${range}`,
      details: { hike: { destination: other.destination, departureAt: other.departureAt, returnAt: other.returnAt } },
    });
  }
  const hike = {
    id: nextHikeId++,
    userId: user.id,
    start,
    destination: destination.trim(),
    route: route.trim(),
    passagePoints: passagePoints.map((p) => p.trim()),
    departureAt,
    returnAt,
    ...party,
  };
  hikes.push(hike);
  return json(201, toHike(hike, now));
}

function updateMyHikeParty(id, body) {
  if (!user) return fail(401, 'UnauthorizedError', 'Authentication required');
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) return fail(400, 'ValidationError', 'hikeId must be a positive integer');
  const { party, error } = parseMockHikeParty(body, true);
  if (error) return fail(400, 'ValidationError', error);
  if (user.role !== 'HIKER') return fail(403, 'ForbiddenError', 'Only hikers can update the party of a hike');
  const capacityError = mockPartyCapacityError(party);
  if (capacityError) return fail(400, 'ValidationError', capacityError);
  const hikerError = mockPartyHikerError(party, user);
  if (hikerError) return fail(400, 'ValidationError', hikerError);

  const hike = hikes.find((item) => item.userId === user.id && item.id === Number(id));
  if (!hike) return fail(404, 'NotFoundError', `Hike ${id} not found`);
  const now = Date.now();
  const saved = toHike(hike, now);
  if (saved.finishedAt) {
    const status = saved.status.toLowerCase();
    return json(409, { error: 'ConflictError', code: 'HIKE_ALREADY_FINISHED',
      message: `Your hike to ${hike.destination} is already ${status} (${saved.finishedAt}): its party can no longer be updated`,
      details: { hike: saved } });
  }
  if (saved.status === 'IN_PROGRESS') {
    return json(422, { error: 'UnprocessableError', code: 'HIKE_STARTED',
      message: `Your hike to ${hike.destination} has already started (${hike.departureAt}): its party can no longer be updated`,
      details: { hike: saved } });
  }
  Object.assign(hike, party);
  return json(200, toHike(hike, now));
}

function listActiveHikes() {
  if (!user) return fail(401, 'UnauthorizedError', 'Authentication required');
  if (!['EMPLOYEE', 'WARDEN'].includes(user.role)) return fail(403, 'ForbiddenError', 'Only staff can list active hikes');
  const now = Date.now();
  const list = hikes.filter((hike) => !hike.finishedAt && now >= hikeInstant(hike.departureAt))
    .sort((a, b) => hikeInstant(a.returnAt) - hikeInstant(b.returnAt) || a.id - b.id)
    .map(({ userId, ...hike }) => {
      const { id, firstName, lastName, phone } = hikeContacts.get(userId);
      const late = now - hikeInstant(hike.returnAt);
      const state = late <= 0 ? 'ON_TIME' : (late >= 120 * MINUTE_MS ? 'OVERDUE' : 'LATE');
      const minutesLate = late <= 0 ? 0 : Math.max(1, Math.floor(late / MINUTE_MS));
      return { ...hike, hiker: { id, firstName, lastName, phone: phone ?? null }, state, minutesLate };
    });
  return json(200, list);
}

function route(method, url, body) {
  const path = url.pathname.replace(/^\/api/, '');

  if (method === 'GET' && path === '/auth/me') {
    return user ? json(200, user) : fail(401, 'UnauthorizedError', 'Not logged in');
  }
  if (method === 'POST' && path === '/auth/login') {
    const email = body?.email?.toLowerCase();
    user = accounts.get(email) ?? { ...HIKER, ...(email && { email }) };
    return json(200, user);
  }
  if (method === 'POST' && path === '/auth/register') {
    const { email = HIKER.email, firstName = HIKER.firstName, lastName = HIKER.lastName, phone = null } = body ?? {};
    const address = email.toLowerCase();
    if (accounts.has(address)) return fail(409, 'ConflictError', 'An account already uses this email');
    user = { id: nextAccountId++, firstName, lastName, email: address, phone, role: 'HIKER' };
    accounts.set(address, user);
    hikeContacts.set(user.id, user);
    return json(201, user);
  }
  if (method === 'POST' && path === '/auth/logout') {
    user = null;
    return json(204, null);
  }

  if (method === 'GET' && path === '/slots') {
    return json(200, SLOTS.map(toSlotDto));
  }

  const slotMenu = path.match(/^\/slots\/(\d+)\/menu$/);
  if (method === 'GET' && slotMenu) {
    const slot = SLOTS.find((s) => s.slotId === Number(slotMenu[1]));
    if (!slot) return fail(404, 'NotFoundError', `Slot ${slotMenu[1]} not found`);
    const { slotId, date, startsAt, endsAt, meal } = slot;
    return json(200, { slotId, date, startsAt, endsAt, menu: MENUS[meal] });
  }

  const seating = path.match(/^\/slots\/(\d+)\/seating$/);
  if (method === 'GET' && seating) {
    const slotId = Number(seating[1]);
    const partySize = Number(url.searchParams.get('partySize'));
    if (!(partySize >= 1)) return fail(400, 'ValidationError', 'partySize must be a positive integer');
    const slot = SLOTS.find((s) => s.slotId === slotId);
    const closed = checkOpen(slot, slotId);
    if (closed) return closed;
    const tables = seat(slot, partySize);
    return tables ? json(200, { slotId, partySize, tables }) : noSeats();
  }

  if (method === 'POST' && path === '/bookings') {
    if (!user) return fail(401, 'UnauthorizedError', 'Authentication required');
    if (user.role !== 'HIKER') return fail(403, 'ForbiddenError', 'Only hikers can create bookings');
    const { slotId, partySize, tables } = body ?? {};
    if (!(partySize >= 1) || !Array.isArray(tables)) return fail(400, 'ValidationError', 'Invalid booking');
    const requirements = toRequirements(body.requirements, partySize);
    if (!requirements) return fail(400, 'ValidationError', 'Invalid requirements');
    const slot = SLOTS.find((s) => s.slotId === slotId);
    const closed = checkOpen(slot, slotId);
    if (closed) return closed;
    if (booked.has(`${user.id}#${slotId}`)) {
      return fail(422, 'UnprocessableError', 'You already have a booking for this slot');
    }

    if (isSlot(slot, 3, 0)) return fail(422, 'UnprocessableError', 'Bookings close two hours before the meal');
    if (isSlot(slot, 1, 3)) {
      slot.tables.forEach((t, i) => { t.free = i === 0 ? 1 : 0; });
      return noSeats();
    }
    if (isSlot(slot, 3, 1) && !tablesChangedOnce) {
      tablesChangedOnce = true;
      const taken = slot.tables.find((t) => t.tableNumber === tables[0]?.tableNumber);
      if (taken) taken.free = 0;
    }

    const proposed = seat(slot, partySize);
    if (!proposed) return noSeats();
    const requested = [...tables].sort((a, b) => a.tableNumber - b.tableNumber);
    if (!sameTables(requested, proposed)) {
      return fail(409, 'ConflictError', 'The chosen tables are no longer the ones proposed for this party', 'TABLES_CHANGED');
    }

    proposed.forEach(({ tableNumber, seats }) => {
      slot.tables.find((t) => t.tableNumber === tableNumber).free -= seats;
    });
    booked.add(`${user.id}#${slotId}`);
    const id = nextBookingId++;
    bookings.push({ id, userId: user.id, slotId, partySize, tables: requested, requirements });
    return json(201, { id, date: slot.date, slotId, partySize, tables: requested, requirements });
  }

  if (method === 'GET' && path === '/bookings') {
    if (!user) return fail(401, 'UnauthorizedError', 'Authentication required');
    if (user.role !== 'HIKER') return fail(403, 'ForbiddenError', 'Only hikers have bookings');
    const list = bookings
      .filter((b) => b.userId === user.id && !b.cancelled && slotOf(b).date >= toDay(new Date()))
      .sort((a, b) => `${slotOf(a).date}${slotOf(a).startsAt}`.localeCompare(`${slotOf(b).date}${slotOf(b).startsAt}`))
      .map((b) => {
        const deadline = changeDeadline(slotOf(b));
        return { ...toMyBooking(b), canChange: Date.now() <= deadline.getTime(), changeableUntil: toMoment(deadline) };
      });
    return json(200, list);
  }

  const change = path.match(/^\/bookings\/(\d+)$/);
  if (method === 'PATCH' && change) return changeMyBooking(Number(change[1]), body);
  if (method === 'DELETE' && change) return cancelMyBooking(Number(change[1]));

  const finishRoute = /^\/hikes\/(\d+)\/finish$/.exec(path);
  if (method === 'POST' && finishRoute) return finishMyHike(Number(finishRoute[1]));
  const partyRoute = /^\/hikes\/([^/]+)\/party$/.exec(path);
  if (method === 'PUT' && partyRoute) return updateMyHikeParty(partyRoute[1], body);
  if (method === 'GET' && path === '/staff/hikes/active') return listActiveHikes();
  if (path === '/hikes') {
    if (method === 'POST') return registerMyHike(body);
    if (method === 'GET') {
      if (!user) return fail(401, 'UnauthorizedError', 'Authentication required');
      if (user.role !== 'HIKER') return fail(403, 'ForbiddenError', 'Only hikers have hikes');
      const now = Date.now();
      const list = hikes
        .filter((h) => h.userId === user.id)
        .sort((a, b) => hikeInstant(a.departureAt) - hikeInstant(b.departureAt) || a.id - b.id)
        .map((hike) => toHike(hike, now));
      return json(200, list);
    }
  }

  return fail(404, 'NotFoundError', `No mock for ${method} ${path}`);
}

// Same signature as fetch, so request.js does not change its handling of the answers.
export async function mockFetch(input, options = {}) {
  await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
  const url = new URL(input, window.location.origin);
  const body = options.body ? JSON.parse(options.body) : undefined;
  return route((options.method ?? 'GET').toUpperCase(), url, body);
}
