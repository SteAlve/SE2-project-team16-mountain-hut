// Acceptance tests for docs/e2e-definitions/MH-12-monitor-occupancy-e2e-scenarios.md.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { expect, test as base } from '@playwright/test';

const serverEnvFile = new URL('../../server/.env', import.meta.url);
const serverEnv = existsSync(serverEnvFile) ? parseEnv(readFileSync(serverEnvFile, 'utf8')) : {};
const ZONE = process.env.HUT_TIME_ZONE ?? serverEnv.HUT_TIME_ZONE ?? 'Europe/Rome';
const PASSWORD = 'quota-e2e-mh12';
const STAFF_SLOTS = '/api/staff/slots';
const STAFF_TABLE_SETS = '/api/staff/table-sets';
const MAILPIT = process.env.MAILPIT_URL;
const PHONE = { width: 390, height: 844 };
const COLOURS = {
  free: { background: 'rgb(228, 242, 231)', text: 'rgb(31, 107, 59)' },
  partial: { background: 'rgb(252, 241, 211)', text: 'rgb(133, 88, 0)' },
  full: { background: 'rgb(251, 230, 228)', text: 'rgb(163, 39, 30)' },
};
const TIMES = [['09:00', '10:00'], ['12:00', '13:00'], ['15:00', '16:00'], ['18:00', '19:00']];
let db;
let bookings;
let slots;
let tableSets;
let users;
let passwordHash;

// Every case owns its database records and the mail sent by its booking operations.
const test = base.extend({
  scenario: async ({ request }, use) => {
    const f = { userIds: [], setIds: [], slotIds: [], mailRecipients: [] };
    try {
      await use(f);
    } finally {
      try {
        // Include API-created bookings even if the test failed before reading the response.
        await db.inTransaction(async () => {
          await db.run('DELETE FROM booking WHERE hiker_id = ANY($1::INTEGER[]) OR slot_id = ANY($2::INTEGER[])',
            [f.userIds, f.slotIds]);
          await db.run('DELETE FROM slot WHERE id = ANY($1::INTEGER[])', [f.slotIds]);
          await db.run('DELETE FROM hut_table WHERE table_set_id = ANY($1::INTEGER[])', [f.setIds]);
          await db.run('DELETE FROM table_set WHERE id = ANY($1::INTEGER[])', [f.setIds]);
          await db.run('DELETE FROM app_user WHERE id = ANY($1::INTEGER[])', [f.userIds]);
        });
      } finally {
        await clearMail(request, f.mailRecipients);
      }
    }
  },
});

const databaseName = (url) => decodeURIComponent(new URL(url).pathname.slice(1));

// The launcher uses DATABASE_URL. Validate the original environment before loading the DAOs.
function requireE2eDatabase() {
  const url = process.env.E2E_DATABASE_URL;
  expect(url, 'Set E2E_DATABASE_URL to the dedicated migrated database').toBeTruthy();
  expect(new URL(url).protocol, 'Use a PostgreSQL connection URL').toMatch(/^postgres(?:ql)?:$/);
  const name = databaseName(url);
  expect(name, 'Use a database named for E2E').toMatch(/(?:^|[-_])e2e(?:$|[-_])/i);
  expect(name, 'Keep E2E separate from development, production and integration databases')
    .not.toMatch(/(?:^|[-_])(?:dev|development|prod|production|integration)(?:$|[-_])/i);
  // Other suites can already have copied the E2E URL into inherited variables during discovery.
  const inherited = [process.env.DATABASE_URL, process.env.TEST_DATABASE_URL].filter((value) => value !== url);
  for (const other of [serverEnv.DATABASE_URL, serverEnv.TEST_DATABASE_URL, ...inherited].filter(Boolean)) {
    expect(name, 'Use a database distinct from the configured application and integration databases')
      .not.toBe(databaseName(other));
  }
  expect(process.env.NODE_ENV ?? serverEnv.NODE_ENV ?? '', 'Run the server in development E2E mode')
    .not.toMatch(/^(?:test|production)$/);
  return { url, name };
}

async function checkMailpit(request, { host, port, user, password }) {
  expect(MAILPIT, 'Set MAILPIT_URL for the local test mail service').toBeTruthy();
  const mailHost = new URL(MAILPIT).hostname;
  const loopback = ['localhost', '127.0.0.1', '::1', '[::1]'];
  expect(host === mailHost || (loopback.includes(host) && loopback.includes(mailHost)),
    'Point backend SMTP at the Mailpit host').toBe(true);
  expect((await request.get(new URL('/api/v1/info', MAILPIT).href)).ok(), 'Mailpit API is reachable').toBe(true);

  // Verify the actual SMTP settings with the same mail transport as the backend, without sending mail.
  const nodemailer = createRequire(new URL('../../server/package.json', import.meta.url))('nodemailer');
  const transport = nodemailer.createTransport({
    host, port, secure: port === 465, auth: user ? { user, pass: password } : undefined,
    connectionTimeout: 5_000, greetingTimeout: 5_000, socketTimeout: 5_000,
  });
  try {
    await transport.verify();
  } finally {
    transport.close();
  }
}

test.use({ timezoneId: ZONE });
test.beforeAll(async ({ request }) => {
  const { url, name } = requireE2eDatabase();
  process.env.DATABASE_URL = url;
  const { config } = await import('../../server/src/config.js');
  expect(config.databaseUrlVariable).toBe('DATABASE_URL');
  expect(config.databaseUrl === url, 'The fixture and launcher must use E2E_DATABASE_URL').toBe(true);
  const clientDir = new URL('../../client/', import.meta.url);
  const { loadEnv } = createRequire(new URL('package.json', clientDir))('vite');
  const clientEnv = loadEnv('development', fileURLToPath(clientDir));
  expect(clientEnv.VITE_HUT_TIME_ZONE ?? 'Europe/Rome', 'Match the frontend and backend hut time zones')
    .toBe(config.hutTimeZone);

  db = await import('../../server/src/dao/db.js');
  const schema = await db.get(`
    SELECT current_database() AS name, NOT EXISTS (
      SELECT 1 FROM (VALUES ('booking_table', 'seat_count'), ('booking', 'cancelled_at'),
        ('hut_table', 'seat_capacity'), ('app_user', 'must_change_password'),
        ('booking_requirement', 'booking_id'), ('slot', 'menu')) AS needed(table_name, column_name)
      WHERE NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = current_schema()
        AND c.table_name = needed.table_name AND c.column_name = needed.column_name)
    ) AS "occupancyColumns", EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'slot_no_overlap' AND conrelid = to_regclass('slot')
    ) AS "nonOverlappingSlots"
  `);
  expect(schema, 'The dedicated database must have the booking, slot and account migrations')
    .toEqual({ name, occupancyColumns: true, nonOverlappingSlots: true });
  await checkMailpit(request, config.mail);

  [bookings, slots, tableSets, users] = await Promise.all([
    import('../../server/src/dao/bookings.js'), import('../../server/src/dao/slots.js'),
    import('../../server/src/dao/tableSets.js'), import('../../server/src/dao/users.js'),
  ]);
  const { hash } = await import('../../server/src/passwordHasher.js');
  passwordHash = await hash(PASSWORD);
});
test.afterAll(async () => { await db?.close(); });

async function clearMail(request, recipients) {
  const ids = new Set();
  for (const email of recipients) {
    const response = await request.get(new URL('/api/v1/search', MAILPIT).href, {
      params: { query: `to:"${email}"`, limit: 100 },
    });
    expect(response.ok(), 'Look up mail for a fixture recipient').toBe(true);
    const { messages } = await response.json();
    for (const { ID, To } of messages ?? []) {
      if (To?.length === 1 && To[0].Address === email && typeof ID === 'string' && ID) ids.add(ID);
    }
  }
  // An empty ID array is Mailpit's delete-all operation.
  if (ids.size > 0) {
    const response = await request.delete(new URL('/api/v1/messages', MAILPIT).href, { data: { IDs: [...ids] } });
    expect(response.ok(), 'Remove only mail for MH-12 fixture recipients').toBe(true);
  }
}

async function newUser(f, role = 'HIKER') {
  const user = await users.insert({
    firstName: 'Occupancy', lastName: 'Fixture', email: `mh12-${randomUUID()}@example.com`,
    phone: null, role, passwordHash,
  });
  f.userIds.push(user.id);
  return user;
}

async function expectStatus(response, status) {
  const actual = response.status();
  const detail = actual === status ? '' : ` — ${await response.text()}`;
  expect(actual, `HTTP ${status} from ${new URL(response.url()).pathname}${detail}`).toBe(status);
}

async function loginApi(api, user) {
  const response = await api.post('/api/auth/login', { data: { email: user.email, password: PASSWORD } });
  await expectStatus(response, 200);
}

async function asUser(playwright, baseURL, user, action) {
  const api = await playwright.request.newContext({ baseURL });
  try {
    await loginApi(api, user);
    return await action(api);
  } finally {
    await api.dispose();
  }
}

// Fixture dates use hut days from PostgreSQL and independent civil-day arithmetic.
function addDays(day, offset) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

async function futureDays(count = 1, firstOffset = 4) {
  // Start with early, unoccupied dates so the staff day strip usually needs no expansion.
  const candidate = await db.get(`
    WITH days AS (
      SELECT (now() AT TIME ZONE $1)::date + n AS day FROM generate_series($3::integer, 12) n
    )
    SELECT day::text FROM days WHERE NOT EXISTS (
      SELECT 1 FROM slot WHERE service_date >= day AND service_date < day + $2::integer
    ) ORDER BY day LIMIT 1`, [ZONE, count, firstOffset]);
  expect(candidate, 'Unused fixture dates in the staff day strip').toBeTruthy();
  return Array.from({ length: count }, (_, offset) => addDays(candidate.day, offset));
}

async function startedTime() {
  const candidate = await db.get(`
    WITH hut AS (SELECT now() AT TIME ZONE $1 AS local_time), candidates AS (
      SELECT local_time, local_time::date - day_offset AS day,
        make_time(hour, 0, 0) AS starts, make_time(hour + 1, 0, 0) AS ends
      FROM hut CROSS JOIN generate_series(0, 1) day_offset CROSS JOIN generate_series(8, 21) hour
    )
    SELECT day::text AS date, starts::text AS "startsAt", ends::text AS "endsAt",
      CASE WHEN day < local_time::date THEN (day + time '22:30') AT TIME ZONE $1 END AS "browserTime"
    FROM candidates
    WHERE day + starts < local_time - interval '30 minutes'
      AND (day < local_time::date OR local_time::time < time '23:58')
      AND NOT EXISTS (SELECT 1 FROM slot WHERE service_date = day AND starts_at < ends AND ends_at > starts)
    ORDER BY day DESC, starts LIMIT 1`, [ZONE]);
  expect(candidate, 'A non-overlapping started slot today or on the previous hut day').toBeTruthy();
  return candidate;
}

async function newSet(f, capacities, order = capacities.map((_, index) => index + 1)) {
  const name = `MH-12 occupancy ${randomUUID()}`;
  const tableSetId = await tableSets.insert({
    name, tables: order.map((tableNumber) => ({ tableNumber, capacity: capacities[tableNumber - 1] })),
  });
  expect(tableSetId).not.toBeNull();
  f.setIds.push(tableSetId);
  const tables = await db.all(`SELECT id, table_number AS "tableNumber", seat_capacity AS capacity
    FROM hut_table WHERE table_set_id = $1 ORDER BY table_number`, [tableSetId]);
  expect(tables.map(({ capacity }) => capacity)).toEqual(capacities);
  return { tableSetId, name, tables };
}

async function newSlot(f, date, [startsAt, endsAt], set = null) {
  const item = await slots.insert({ serviceDate: date, startsAt, endsAt, tableSetId: set?.tableSetId ?? null });
  expect(item, `Available fixture time ${date} ${startsAt}–${endsAt}`).toBeTruthy();
  f.slotIds.push(item.slotId);
  return { ...item, date, startsAt, endsAt, set };
}

const sum = (values) => values.reduce((total, value) => total + value, 0);

async function seedBooking(f, slot, seats, owner) {
  const hiker = owner ?? await newUser(f);
  const tableAssignments = seats.flatMap((seatCount, index) => seatCount > 0
    ? [{ tableId: slot.set.tables[index].id, seatCount }]
    : []);
  return bookings.createWithTableAssignments({
    hikerId: hiker.id, slotId: slot.slotId, partySize: sum(seats), tableAssignments,
  });
}

async function persistedBooking(id) {
  const booking = await db.get(`SELECT id, hiker_id AS "hikerId", slot_id AS "slotId",
    table_set_id AS "tableSetId", party_size AS "partySize", cancelled_at AS "cancelledAt"
    FROM booking WHERE id = $1`, [id]);
  const allocations = await db.all(`SELECT a.slot_id AS "slotId", a.table_set_id AS "tableSetId",
    a.hut_table_id AS "tableId", t.table_number AS "tableNumber", a.seat_count AS seats
    FROM booking_table a JOIN hut_table t ON t.id = a.hut_table_id
    WHERE a.booking_id = $1 ORDER BY t.table_number`, [id]);
  return { booking, allocations };
}

function expectActiveAllocation(saved, hiker, slot, partySize) {
  expect(saved.booking).toMatchObject({
    hikerId: hiker.id, slotId: slot.slotId, tableSetId: slot.set.tableSetId, partySize, cancelledAt: null,
  });
  expect(sum(saved.allocations.map(({ seats }) => seats))).toBe(partySize);
  for (const allocation of saved.allocations) {
    const table = slot.set.tables.find(({ tableNumber }) => tableNumber === allocation.tableNumber);
    expect(table).toBeDefined();
    expect(allocation).toMatchObject({ slotId: slot.slotId, tableSetId: slot.set.tableSetId, tableId: table.id });
    expect(allocation.seats).toBeGreaterThan(0);
  }
}

function addAllocations(slot, initial, allocations) {
  return slot.set.tables.map(({ id }, index) => initial[index]
    + sum(allocations.filter(({ tableId }) => tableId === id).map(({ seats }) => seats)));
}

function expectedOccupancy(slot, seats = []) {
  const tables = slot.set?.tables.map(({ tableNumber, capacity }, index) => ({
    tableNumber, capacity, bookedSeats: seats[index] ?? 0,
  })) ?? [];
  const totalSeats = sum(tables.map(({ capacity }) => capacity));
  const bookedSeats = sum(tables.map(({ bookedSeats }) => bookedSeats));
  const tableSet = slot.set && { tableSetId: slot.set.tableSetId, name: slot.set.name, tables, totalSeats };
  return { slotId: slot.slotId, date: slot.date, totalSeats, bookedSeats, freeSeats: totalSeats - bookedSeats, tableSet };
}

async function fixtureSnapshot(f) {
  const [slotRows, sets, tables, bookingRows, allocations] = await Promise.all([
    db.all('SELECT * FROM slot WHERE id = ANY($1::INTEGER[]) ORDER BY id', [f.slotIds]),
    db.all('SELECT * FROM table_set WHERE id = ANY($1::INTEGER[]) ORDER BY id', [f.setIds]),
    db.all('SELECT * FROM hut_table WHERE table_set_id = ANY($1::INTEGER[]) ORDER BY id', [f.setIds]),
    db.all('SELECT * FROM booking WHERE slot_id = ANY($1::INTEGER[]) ORDER BY id', [f.slotIds]),
    db.all('SELECT * FROM booking_table WHERE slot_id = ANY($1::INTEGER[]) ORDER BY booking_id, hut_table_id', [f.slotIds]),
  ]);
  return { slotRows, sets, tables, bookingRows, allocations };
}

// Staff navigation and occupancy assertions use expected labels independent of the client formatters.
const shortDay = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short',
});
function dayName(day) {
  const { weekday, day: number, month } = Object.fromEntries(shortDay.formatToParts(new Date(`${day}T12:00:00Z`))
    .map(({ type, value }) => [type, value]));
  return `${weekday} ${number} ${month}`;
}

const dayHeading = (page, date) => page.getByRole('heading', { level: 2, name: new RegExp(`^${dayName(date)}`) });
const dayList = (page, date) => page.getByRole('list', { name: new RegExp(`^${dayName(date)}`) });
const slotTime = (scope, { startsAt, endsAt }) =>
  scope.getByText(`${startsAt.slice(0, 5)} – ${endsAt.slice(0, 5)}`, { exact: true });
const slotCard = (page, slot) => dayList(page, slot.date).getByRole('listitem').filter({ has: slotTime(page, slot) });
const legend = (page) => page.getByRole('list', { name: 'Colours of the occupancy' });

async function selectDay(page, date) {
  const radio = page.getByRole('radiogroup').getByRole('radio', { name: new RegExp(`^${dayName(date)}(?:\\s|$)`) });
  await expect(radio).toBeEnabled();
  if (await radio.getAttribute('aria-checked') !== 'true') await radio.click();
  await expect(radio).toBeChecked();
  await expect(dayList(page, date)).toBeVisible();
}

const isRequest = (request, method, path) => request.method() === method && new URL(request.url()).pathname === path;
const isStaffSlotsRequest = (request) => isRequest(request, 'GET', STAFF_SLOTS);

async function loadSlots(page, date, navigate) {
  const [response] = await Promise.all([
    page.waitForResponse((response) => {
      if (!isStaffSlotsRequest(response.request())) return false;
      const { searchParams } = new URL(response.url());
      return searchParams.get('from') <= date && date <= searchParams.get('to');
    }),
    navigate(),
  ]);
  await expect(page).toHaveURL(/\/slots$/);
  await expectStatus(response, 200);
  const rows = await response.json();
  await selectDay(page, date);
  return rows;
}

async function openStaff(page, employee, date) {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(employee.email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  return loadSlots(page, date, async () => {
    const [response] = await Promise.all([
      page.waitForResponse((response) => isRequest(response.request(), 'POST', '/api/auth/login')),
      page.getByRole('button', { name: 'Log in', exact: true }).click(),
    ]);
    await expectStatus(response, 200);
  });
}

const openEmployee = async (page, f, date) => openStaff(page, await newUser(f, 'EMPLOYEE'), date);
const reloadSlots = (page, date) => loadSlots(page, date, () => page.reload());

function expectApiSlot(rows, expected) {
  expect(rows.find(({ slotId }) => slotId === expected.slotId)).toMatchObject(expected);
}

const stateFor = (booked, capacity) => booked === 0 ? 'free' : booked === capacity ? 'full' : 'partial';
const bookedLabel = (booked, capacity) => `${booked} of ${capacity} ${capacity === 1 ? 'seat' : 'seats'} booked`;
const freeLabel = (free) => free === 0 ? 'full' : `${free} free`;
const ratioLabel = (card, expected) => card.getByText(`${expected.bookedSeats}/${expected.totalSeats}`, { exact: true });
const remainingLabel = (card, expected) => card.getByText(freeLabel(expected.freeSeats), { exact: true });

async function expectColour(locator, booked, capacity) {
  const colour = COLOURS[stateFor(booked, capacity)];
  await expect(locator).toHaveCSS('background-color', colour.background);
  await expect(locator).toHaveCSS('color', colour.text);
}

async function expectSlotLabels(card, expected) {
  const ratio = ratioLabel(card, expected);
  const remaining = remainingLabel(card, expected);
  await expect(ratio).toBeVisible();
  await expect(remaining).toBeVisible();
  await expect(ratio).toHaveAttribute('aria-hidden', 'true');
  await expect(remaining).toHaveAttribute('aria-hidden', 'true');
  expect(await card.ariaSnapshot()).toContain(
    `${bookedLabel(expected.bookedSeats, expected.totalSeats)}, ${freeLabel(expected.freeSeats)}`,
  );
}

async function expectTableLabels(page, card, tables, { colours = false } = {}) {
  const chips = card.getByRole('list', { name: 'Tables', exact: true }).getByRole('listitem');
  await expect(chips).toHaveCount(tables.length);
  expect(await chips.getByText(/^T\d+$/).allTextContents()).toEqual(tables.map(({ tableNumber }) => `T${tableNumber}`));
  for (const { tableNumber, capacity, bookedSeats } of tables) {
    const chip = chips.filter({ has: page.getByText(`T${tableNumber}`, { exact: true }) });
    const ratio = chip.getByText(`· ${bookedSeats}/${capacity}`, { exact: true });
    await expect(ratio).toBeVisible();
    await expect(ratio).toHaveAttribute('aria-hidden', 'true');
    const accessible = await chip.ariaSnapshot();
    expect(accessible).toContain(`T${tableNumber}`);
    expect(accessible).toContain(bookedLabel(bookedSeats, capacity));
    if (colours) await expectColour(chip, bookedSeats, capacity);
  }
}

async function expectConfigured(page, slot, expected, { colours = false } = {}) {
  const card = slotCard(page, slot);
  await expectSlotLabels(card, expected);
  await expectTableLabels(page, card, expected.tableSet.tables, { colours });
  if (colours) await expectColour(ratioLabel(card, expected).locator('..'), expected.bookedSeats, expected.totalSeats);
}

async function expectUnconfigured(card) {
  await expect(card.getByText('No tables yet', { exact: true })).toBeVisible();
  await expect(card.getByText('0 seats: hikers cannot book this time.', { exact: true })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Choose tables', exact: true })).toBeVisible();
  await expect(card.getByRole('list', { name: 'Tables', exact: true })).toHaveCount(0);
  await expect(card.getByText(/\d+\/\d+|^full$/i)).toHaveCount(0);
  await expect(card).toHaveCSS('border-top-style', 'dashed');
}

async function expectLegend(page) {
  await expect(legend(page)).toBeVisible();
  await expect(legend(page).getByRole('listitem')).toHaveText(['All free', 'Partly booked', 'Full']);
}

test('S1 — staff views free, partial, full and unconfigured slots', async ({ page, scenario: f }) => {
  const [date] = await futureDays();
  const set = await newSet(f, [8, 12]);
  const free = await newSlot(f, date, TIMES[0], set);
  const partial = await newSlot(f, date, TIMES[1], set);
  const full = await newSlot(f, date, TIMES[2], set);
  const unconfigured = await newSlot(f, date, TIMES[3]);
  await seedBooking(f, partial, [0, 8]);
  await seedBooking(f, full, [8, 12]);

  const rows = await openEmployee(page, f, date);
  for (const [slot, seats] of [[free, [0, 0]], [partial, [0, 8]], [full, [8, 12]]]) {
    const expected = expectedOccupancy(slot, seats);
    expectApiSlot(rows, expected);
    await expectConfigured(page, slot, expected, { colours: true });
  }
  expectApiSlot(rows, expectedOccupancy(unconfigured));
  await expectUnconfigured(slotCard(page, unconfigured));
  await expect(dayHeading(page, date)).toContainText('4 slots · 60 seats');
  await expectLegend(page);
});

test('S1 variant — a started slot retains its occupancy', async ({ page, scenario: f }) => {
  const { date, startsAt, endsAt, browserTime } = await startedTime();
  const set = await newSet(f, [4, 6]);
  const slot = await newSlot(f, date, [startsAt, endsAt], set);
  await seedBooking(f, slot, [2, 1]);
  // When today's usable intervals have not started yet, expose yesterday only in this browser.
  if (browserTime) await page.clock.setFixedTime(browserTime);

  const rows = await openEmployee(page, f, date);
  const expected = expectedOccupancy(slot, [2, 1]);
  expectApiSlot(rows, expected);
  await expectConfigured(page, slot, expected);
  await expect(slotCard(page, slot).getByText(/booking (?:is )?closed|closed for booking/i)).toHaveCount(0);
});

test('S2 — table occupancy counts shared and split allocations in table order', async ({ page, scenario: f }) => {
  const [date] = await futureDays();
  const set = await newSet(f, [4, 4, 6, 1], [3, 1, 4, 2]);
  const slot = await newSlot(f, date, TIMES[1], set);
  await seedBooking(f, slot, [0, 1, 5, 0]);
  await seedBooking(f, slot, [0, 1, 0, 0]);
  await seedBooking(f, slot, [0, 0, 1, 0]);
  await seedBooking(f, slot, [0, 0, 0, 1]);

  const rows = await openEmployee(page, f, date);
  const expected = expectedOccupancy(slot, [0, 2, 6, 1]);
  expectApiSlot(rows, expected);
  await expectConfigured(page, slot, expected, { colours: true });
});

async function genericSet(response, id) {
  await expectStatus(response, 200);
  return (await response.json()).find(({ tableSetId }) => tableSetId === id);
}

test('S3 — a shared table set keeps independent slot occupancy across dates and staff roles',
  async ({ page, browser, baseURL, scenario: f }) => {
    const [date, nextDate] = await futureDays(2);
    const set = await newSet(f, [4, 6]);
    const a = await newSlot(f, date, TIMES[0], set);
    const b = await newSlot(f, date, TIMES[1], set);
    const c = await newSlot(f, nextDate, TIMES[0], set);
    await seedBooking(f, a, [2, 3]);
    await seedBooking(f, b, [0, 6]);
    await seedBooking(f, c, [1, 0]);
    const expectedA = expectedOccupancy(a, [2, 3]);
    const expectedB = expectedOccupancy(b, [0, 6]);
    const expectedC = expectedOccupancy(c, [1, 0]);
    const before = await fixtureSnapshot(f);
    const [setResponse, rows] = await Promise.all([
      page.waitForResponse((response) => isRequest(response.request(), 'GET', STAFF_TABLE_SETS)),
      openEmployee(page, f, date),
    ]);
    const beforeSet = await genericSet(setResponse, set.tableSetId);
    expect(beforeSet).toEqual({
      tableSetId: set.tableSetId, name: set.name, totalSeats: 10,
      tables: [{ tableNumber: 1, capacity: 4 }, { tableNumber: 2, capacity: 6 }],
    });

    for (const expected of [expectedA, expectedB, expectedC]) expectApiSlot(rows, expected);
    await expectConfigured(page, a, expectedA);
    await expectConfigured(page, b, expectedB);
    await selectDay(page, nextDate);
    await expectConfigured(page, c, expectedC);
    await expect(dayList(page, date)).toHaveCount(0);
    await selectDay(page, date);
    await expectConfigured(page, a, expectedA);
    await expectConfigured(page, b, expectedB);
    await expect(dayList(page, nextDate)).toHaveCount(0);

    const context = await browser.newContext({ baseURL, timezoneId: ZONE });
    try {
      const warden = await context.newPage();
      expectApiSlot(await openStaff(warden, await newUser(f, 'WARDEN'), nextDate), expectedC);
      await expectConfigured(warden, c, expectedC);
    } finally {
      await context.close();
    }

    expect(await genericSet(await page.request.get(STAFF_TABLE_SETS), set.tableSetId)).toEqual(beforeSet);
    expect(await fixtureSnapshot(f)).toEqual(before);
  });

// Booking lifecycle cases seed known initial counts and use real APIs for the change under test.
async function reservationFixture(f) {
  const [date] = await futureDays(1, 2);
  const set = await newSet(f, [6, 6]);
  const target = await newSlot(f, date, TIMES[0], set);
  const other = await newSlot(f, date, TIMES[1], set);
  await seedBooking(f, target, [2, 0]);
  await seedBooking(f, other, [0, 1]);
  return { date, target, other, employee: await newUser(f, 'EMPLOYEE'), hiker: await newUser(f) };
}

async function bookThree(f, api, slot, hiker, { staff = false } = {}) {
  const prefix = staff ? '/api/staff' : '/api';
  const preview = await api.get(`${prefix}/slots/${slot.slotId}/seating`, { params: { partySize: 3 } });
  await expectStatus(preview, 200);
  const { tables } = await preview.json();
  f.mailRecipients.push(hiker.email);
  const response = await api.post(`${prefix}/bookings`, {
    data: { slotId: slot.slotId, partySize: 3, tables, ...(staff ? { hikerId: hiker.id } : {}) },
  });
  await expectStatus(response, 201);
  const { id } = await response.json();
  const saved = await persistedBooking(id);
  expectActiveAllocation(saved, hiker, slot, 3);
  expect(saved.allocations.map(({ tableNumber, seats }) => ({ tableNumber, seats })))
    .toEqual([...tables].sort((a, b) => a.tableNumber - b.tableNumber));
  return saved.allocations;
}

async function expectBookingDelta(page, { date, target, other }, allocations) {
  const rows = await reloadSlots(page, date);
  const changed = expectedOccupancy(target, addAllocations(target, [2, 0], allocations));
  const unchanged = expectedOccupancy(other, [0, 1]);
  expect(changed).toMatchObject({ totalSeats: 12, bookedSeats: 5, freeSeats: 7 });
  expectApiSlot(rows, changed);
  expectApiSlot(rows, unchanged);
  await expectConfigured(page, target, changed);
  await expectConfigured(page, other, unchanged);
}

async function openPollingView(page, employee, date) {
  const pending = new Set();
  const track = (request) => { if (isStaffSlotsRequest(request)) pending.add(request); };
  const settled = (request) => pending.delete(request);
  page.on('request', track);
  page.on('requestfinished', settled);
  page.on('requestfailed', settled);
  try {
    const rows = await openStaff(page, employee, date);
    const strip = page.getByRole('radiogroup');
    // Let selection scroll and the DayStrip observer run. When the strip expands, the new
    // trailing radio stays disabled until that range loads. The observer preloads within 300px.
    await strip.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect.poll(() => strip.evaluate((element) => element.scrollWidth - element.clientWidth - element.scrollLeft),
      { message: 'The date strip has settled outside its prefetch threshold' }).toBeGreaterThan(300);
    await expect(strip.getByRole('radio').last()).toBeEnabled();
    await expect.poll(() => [...pending].map((request) => request.url()),
      { message: 'Initial and date-navigation staff-slots requests have finished' }).toEqual([]);
    return rows;
  } finally {
    page.off('request', track);
    page.off('requestfinished', settled);
    page.off('requestfailed', settled);
  }
}

test('S4 — a hiker booking appears after manual reload without staff polling',
  async ({ page, playwright, baseURL, scenario: f }) => {
    const data = await reservationFixture(f);
    const { date, target, other, employee, hiker } = data;
    await page.clock.install({ time: new Date() });
    const rows = await openPollingView(page, employee, date);
    const initial = expectedOccupancy(target, [2, 0]);
    expectApiSlot(rows, initial);
    expectApiSlot(rows, expectedOccupancy(other, [0, 1]));
    await expectSlotLabels(slotCard(page, target), initial);

    const beforePause = await page.evaluate(() => Date.now());
    await page.clock.pauseAt(beforePause + 1_000);
    const requests = [];
    const observe = (request) => {
      if (isStaffSlotsRequest(request)) requests.push(request.url());
    };
    let allocations;
    page.on('request', observe);
    try {
      allocations = await asUser(playwright, baseURL, hiker, (api) => bookThree(f, api, target, hiker));
      await expectSlotLabels(slotCard(page, target), initial);
      await page.clock.runFor(10 * 60_000);
      await expectSlotLabels(slotCard(page, target), initial);
      expect(requests, 'Staff slots GETs while the employee page was idle').toEqual([]);
    } finally {
      page.off('request', observe);
      await page.clock.resume();
    }

    await expectBookingDelta(page, data, allocations);
  });

test('S4 variant — an authorized staff reservation contributes the same occupancy delta',
  async ({ page, playwright, baseURL, scenario: f }) => {
    const data = await reservationFixture(f);
    const { date, target, other, employee, hiker } = data;
    const rows = await openStaff(page, employee, date);
    const initial = expectedOccupancy(target, [2, 0]);
    expectApiSlot(rows, initial);
    expectApiSlot(rows, expectedOccupancy(other, [0, 1]));
    await expectSlotLabels(slotCard(page, target), initial);

    const allocations = await asUser(playwright, baseURL, employee,
      (api) => bookThree(f, api, target, hiker, { staff: true }));
    await expectBookingDelta(page, data, allocations);
  });

test('S5 — moving a booking releases source seats and adds destination seats',
  async ({ page, playwright, baseURL, scenario: f }) => {
    const [date] = await futureDays();
    const sourceSet = await newSet(f, [6, 6]);
    const destinationSet = await newSet(f, [5, 5]);
    const a = await newSlot(f, date, TIMES[0], sourceSet);
    const b = await newSlot(f, date, TIMES[1], destinationSet);
    const other = await newSlot(f, date, TIMES[2], sourceSet);
    const owner = await newUser(f);
    const moving = await seedBooking(f, a, [4, 0], owner);
    await seedBooking(f, a, [0, 2]);
    await seedBooking(f, b, [3, 0]);
    await seedBooking(f, other, [1, 0]);
    const unchanged = expectedOccupancy(other, [1, 0]);
    const before = await openEmployee(page, f, date);
    for (const [slot, expected] of [[a, expectedOccupancy(a, [4, 2])], [b, expectedOccupancy(b, [3, 0])], [other, unchanged]]) {
      expectApiSlot(before, expected);
      await expectConfigured(page, slot, expected);
    }

    f.mailRecipients.push(owner.email);
    await asUser(playwright, baseURL, owner, async (api) => {
      const response = await api.patch(`/api/bookings/${moving.id}`, { data: { slotId: b.slotId } });
      await expectStatus(response, 200);
    });
    const moved = await persistedBooking(moving.id);
    expectActiveAllocation(moved, owner, b, 4);
    expect(moved.allocations.some(({ slotId }) => slotId === a.slotId)).toBe(false);

    const after = await reloadSlots(page, date);
    const destination = expectedOccupancy(b, addAllocations(b, [3, 0], moved.allocations));
    expect(destination).toMatchObject({ totalSeats: 10, bookedSeats: 7, freeSeats: 3 });
    for (const [slot, expected] of [[a, expectedOccupancy(a, [0, 2])], [b, destination], [other, unchanged]]) {
      expectApiSlot(after, expected);
      await expectConfigured(page, slot, expected);
    }
  });

test('S6 — cancelling a booking releases only its seats and retains allocation history',
  async ({ page, playwright, baseURL, scenario: f }) => {
    const [date] = await futureDays();
    const set = await newSet(f, [5, 5]);
    const target = await newSlot(f, date, TIMES[0], set);
    const other = await newSlot(f, date, TIMES[1], set);
    const owner = await newUser(f);
    const cancelling = await seedBooking(f, target, [3, 0], owner);
    const remaining = await seedBooking(f, target, [0, 2]);
    const historical = await seedBooking(f, target, [2, 1]);
    await bookings.cancelBooking({ bookingId: historical.id, cancelledAt: new Date() });
    await seedBooking(f, other, [1, 0]);
    const initial = expectedOccupancy(target, [3, 2]);
    const unchanged = expectedOccupancy(other, [1, 0]);
    const historicalBefore = await persistedBooking(historical.id);
    const cancellingBefore = await persistedBooking(cancelling.id);
    const remainingBefore = await persistedBooking(remaining.id);
    expect(historicalBefore.booking.cancelledAt).toBeInstanceOf(Date);
    expect(remainingBefore.booking.cancelledAt).toBeNull();
    const before = await openEmployee(page, f, date);
    expectApiSlot(before, initial);
    expectApiSlot(before, unchanged);
    await expectConfigured(page, target, initial);

    f.mailRecipients.push(owner.email);
    await asUser(playwright, baseURL, owner, async (api) => {
      await expectStatus(await api.delete(`/api/bookings/${cancelling.id}`), 204);
    });
    const cancelled = await persistedBooking(cancelling.id);
    expect(cancelled.booking).toEqual({ ...cancellingBefore.booking, cancelledAt: expect.any(Date) });
    expect(cancelled.allocations).toEqual(cancellingBefore.allocations);
    expect(await persistedBooking(historical.id)).toEqual(historicalBefore);
    expect(await persistedBooking(remaining.id)).toEqual(remainingBefore);

    const expected = expectedOccupancy(target, [0, 2]);
    for (let reload = 0; reload < 2; reload += 1) {
      const rows = await reloadSlots(page, date);
      expectApiSlot(rows, expected);
      expectApiSlot(rows, unchanged);
      await expectConfigured(page, target, expected);
      await expectConfigured(page, other, unchanged);
    }
  });

async function expectPhoneLayout(page, slot, expected) {
  const card = slotCard(page, slot);
  const ratioText = ratioLabel(card, expected);
  const freeText = remainingLabel(card, expected);
  for (const label of [ratioText, freeText]) {
    await expect(label).toBeInViewport({ ratio: 1 });
    expect(await label.evaluate((node) => node.scrollWidth <= node.clientWidth && node.scrollHeight <= node.clientHeight),
      'Occupancy text fits within its visible label').toBe(true);
  }
  const [bounds, time, ratio, free, setName] = await Promise.all([
    card.boundingBox(), slotTime(card, slot).boundingBox(), ratioText.boundingBox(), freeText.boundingBox(),
    card.getByText(slot.set.name, { exact: true }).boundingBox(),
  ]);
  const overlap = (a, b) => Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  expect(ratio.x).toBeGreaterThanOrEqual(time.x + time.width);
  expect(free.x).toBeGreaterThanOrEqual(ratio.x + ratio.width);
  expect(overlap(time, ratio)).toBeGreaterThan(0);
  expect(overlap(ratio, free)).toBeGreaterThan(0);
  expect(free.x + free.width).toBeLessThanOrEqual(bounds.x + bounds.width);

  const chipBoxes = await card.getByRole('list', { name: 'Tables', exact: true }).getByRole('listitem')
    .evaluateAll((chips) => chips.map((chip) => chip.getBoundingClientRect().toJSON()));
  expect(new Set(chipBoxes.map(({ top }) => Math.round(top))).size).toBeGreaterThan(1);
  for (const { top, right, bottom, left } of chipBoxes) {
    expect(top).toBeGreaterThanOrEqual(setName.y + setName.height);
    expect(left).toBeGreaterThanOrEqual(bounds.x);
    expect(right).toBeLessThanOrEqual(bounds.x + bounds.width);
    expect(bottom).toBeLessThanOrEqual(bounds.y + bounds.height);
  }
}

test('S7 — phone cards show readable occupancy and wrapped chips without horizontal overflow',
  async ({ page, scenario: f }) => {
    await page.setViewportSize(PHONE);
    const [date] = await futureDays();
    const set = await newSet(f, Array(8).fill(2));
    const free = await newSlot(f, date, TIMES[0], set);
    const partial = await newSlot(f, date, TIMES[1], set);
    const full = await newSlot(f, date, TIMES[2], set);
    const unconfigured = await newSlot(f, date, TIMES[3]);
    const partialSeats = [2, 1, 0, 0, 0, 0, 0, 0];
    const fullSeats = Array(8).fill(2);
    await seedBooking(f, partial, partialSeats);
    await seedBooking(f, full, fullSeats);

    await openEmployee(page, f, date);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await legend(page).scrollIntoViewIfNeeded();
    await expectLegend(page);
    await expect(legend(page)).toBeInViewport();
    const beforeScroll = await page.evaluate(() => window.scrollY);
    for (const [slot, seats] of [[free, []], [partial, partialSeats], [full, fullSeats]]) {
      const card = slotCard(page, slot);
      // Center the card above the sticky Add a slot bar before checking full visibility.
      await card.evaluate((element) => element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
      await expect(card).toBeInViewport({ ratio: 1 });
      const expected = expectedOccupancy(slot, seats);
      await expectConfigured(page, slot, expected, { colours: true });
      await expectPhoneLayout(page, slot, expected);
    }
    const lowerCard = slotCard(page, unconfigured);
    await lowerCard.scrollIntoViewIfNeeded();
    await expect(lowerCard).toBeInViewport({ ratio: 0.75 });
    await expectUnconfigured(lowerCard);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(beforeScroll);
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth).toBe(clientWidth);
  });
