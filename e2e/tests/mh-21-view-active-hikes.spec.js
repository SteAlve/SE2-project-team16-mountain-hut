// MH-21 acceptance coverage from docs/e2e-definitions/MH-21-view-active-hikes-e2e-scenarios.md.
// The launcher uses the real server clock. Browser time only controls display and polling.
// S3 checks a real future registration and observes a separate fixture start on manual refresh.
// The form-created hike stays in the future for this run because the picker uses five-minute steps.
// S4 samples before and after a real return. S5 crosses real departures independently
// of the exact five- and ten-minute browser polls. These tests cannot pin server time.
// server/test/usecases/listActiveHikes.test.js checks injected time is passed to the DAO.
// server/test/dao/activeHikes.test.js checks departure equality, future exclusion and
// overdue inclusion. Neither suite observes the same hike at T - 1 ms and T, or pins
// the server to the exact expected-return instant during a browser refresh.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { devices, expect, test as base } from '@playwright/test';
import { clock } from '../../server/src/clock.js';

const requireServer = createRequire(new URL('../../server/package.json', import.meta.url));
const envFile = new URL('../../server/.env', import.meta.url);
const fileEnv = existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')) : {};
const ZONE = process.env.HUT_TIME_ZONE ?? fileEnv.HUT_TIME_ZONE ?? 'Europe/Rome';
const MAILPIT = process.env.MAILPIT_URL?.replace(/\/+$/, '');
const PASSWORD = 'quota-e2e-mh21';
const HUT = 'Rifugio Alpe Lunga';
const ACTIVE_API = '/api/staff/hikes/active';
const ACTIVE_PAGE = '/hikes/active';
const MY_API = '/api/hikes';
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const POLL = 5 * MINUTE;
const SLOWMO = Number(process.env.PW_SLOWMO ?? 0);
const SLOWMO_PER_WINDOW = 15 * SLOWMO;
const REAL_TIME_MARGIN = 30_000 + SLOWMO_PER_WINDOW;
// Budget one extended window for S3/S4 or two for S5, plus slowed actions outside those windows.
const TRANSITION_TIMEOUT = 75_000 + SLOWMO_PER_WINDOW + 50 * SLOWMO;
const POLLING_TIMEOUT = 120_000 + 2 * SLOWMO_PER_WINDOW + 25 * SLOWMO;
const LOADING = 'Loading the active hikes…';
const EMPTY = 'No active hikes.';
const ERROR = 'Something went wrong on our side. Try again in a minute.';
const UPDATE = /^Updated \d\d:\d\d$/;
const COUNT = /^\d+ hikes? · (?:at least )?\d+ (?:person|people)$/;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

let pool;
let passwordHash;
const sql = async (query, params) => (await pool.query(query, params)).rows;
const databaseName = (url) => decodeURIComponent(new URL(url).pathname.slice(1));

async function validateEnvironment(request) {
  const url = process.env.E2E_DATABASE_URL;
  expect(url, 'Set E2E_DATABASE_URL to a dedicated, migrated PostgreSQL database').toBeTruthy();
  expect(new URL(url).protocol).toMatch(/^postgres(?:ql)?:$/);
  const name = databaseName(url);
  expect(name, 'Use a database named for E2E or tests').toMatch(/(?:^|[-_])(?:e2e|test)(?:$|[-_])/i);
  expect(name, 'Do not use a development or production database').not.toMatch(/(?:^|[-_])(?:dev|development|prod|production)(?:$|[-_])/i);
  // Some existing specs assign the E2E URL to process.env.DATABASE_URL during discovery.
  const inherited = process.env.DATABASE_URL === url ? undefined : process.env.DATABASE_URL;
  for (const other of [fileEnv.DATABASE_URL, inherited].filter(Boolean)) {
    expect(name, 'Do not use the configured application database').not.toBe(databaseName(other));
  }
  expect(process.env.NODE_ENV ?? fileEnv.NODE_ENV ?? '', 'Run the server in development E2E mode').not.toMatch(/^(test|production)$/);
  const clientDir = new URL('../../client/', import.meta.url);
  const { loadEnv } = createRequire(new URL('package.json', clientDir))('vite');
  const clientEnv = loadEnv('development', fileURLToPath(clientDir));
  expect(clientEnv.VITE_HUT_TIME_ZONE ?? 'Europe/Rome', 'Match the frontend and backend hut time zones').toBe(ZONE);
  const smtpHost = process.env.SMTP_HOST ?? fileEnv.SMTP_HOST;
  if (MAILPIT) {
    expect(smtpHost, 'Point the backend SMTP transport at Mailpit').toBeTruthy();
    expect((await request.get(`${MAILPIT}/api/v1/info`)).ok(), 'Mailpit must be reachable').toBe(true);
  } else {
    expect(smtpHost, 'Set MAILPIT_URL when SMTP is configured so fixture mail can be cleaned up').toBeFalsy();
  }
  return { url, name };
}

function addDays(day, offset) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

const at = (day, time) => clock.at(day, time, ZONE).getTime();
const local = (time) => clock.localDateTime(time, ZONE);

async function deleteFixtures(f) {
  if (!f.users.length) return;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM hike WHERE hiker_id = ANY($1::integer[])', [f.users]);
    await client.query('DELETE FROM session WHERE user_id = ANY($1::integer[])', [f.users]);
    await client.query('DELETE FROM app_user WHERE id = ANY($1::integer[])', [f.users]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function deleteRegistrationMail(request, { email, destination }) {
  const subject = `Your hike is registered: ${destination}`;
  const found = await request.get(`${MAILPIT}/api/v1/search`, { params: { query: `to:"${email}"`, limit: 100 } });
  expect(found.ok(), await found.text()).toBe(true);
  const { messages } = await found.json();
  const matches = (messages ?? []).filter(({ Subject, To }) =>
    Subject === subject && Array.isArray(To) && To.length === 1 && To[0]?.Address === email);
  const ids = [...new Set(matches.map(({ ID }) => ID))];
  if (!ids.length) return;
  expect(ids.every((id) => typeof id === 'string' && /^[A-Za-z0-9_-]+$/.test(id)),
    'Mailpit returned an invalid ID for fixture registration mail').toBe(true);
  const removed = await request.delete(`${MAILPIT}/api/v1/messages`, { data: { IDs: ids } });
  expect(removed.ok(), await removed.text()).toBe(true);
}

const test = base.extend({
  scenario: async ({ request }, use, testInfo) => {
    expect(testInfo.config.workers, 'Use one worker because the staff list spans all fixture owners.').toBe(1);
    const now = Date.now(); // The launcher runs the backend on this host's real clock.
    const f = {
      now, today: local(now).slice(0, 10), token: randomUUID(), sequence: 0, users: [],
    };
    // Include departures that could become eligible during the longest scenario.
    const unrelated = await sql('SELECT id FROM hike WHERE departure_at <= $1 LIMIT 1', [new Date(now + POLLING_TIMEOUT)]);
    expect(unrelated, 'Unrelated hikes could affect the staff list. Use a clean, dedicated E2E database.').toEqual([]);
    try {
      await use(f);
    } finally {
      try {
        await deleteFixtures(f);
      } finally {
        if (MAILPIT && f.registrationMail) await deleteRegistrationMail(request, f.registrationMail);
      }
    }
  },
});

test.use({ timezoneId: ZONE });
// MH-24 opens a pop-up over every staff page for a hike 2 hours late, and some hikes of these tests are that late.
// MH-21 is about the list, so here there are no alerts (MH-24 has its own tests).
test.beforeEach(async ({ page }) => {
  await page.route('**/api/staff/hike-alerts', (route) => route.fulfill({ json: { overdue: [], returned: [] } }));
});
test.beforeAll(async ({ request }) => {
  const { url, name } = await validateEnvironment(request);
  const { Pool } = requireServer('pg');
  pool = new Pool({ connectionString: url });
  const [connected] = await sql('SELECT current_database() AS name');
  expect(connected.name).toBe(name);
  await sql('SELECT id, start_point, passage_points FROM hike LIMIT 0');
  const { hash } = await import('../../server/src/passwordHasher.js');
  passwordHash = await hash(PASSWORD);
});
test.afterAll(async () => { if (pool) await pool.end(); });

async function createUser(f, role = 'HIKER') {
  const firstName = `E2E ${++f.sequence}`;
  const lastName = `MH21 ${f.token.slice(0, 8)}`;
  const email = `mh21-${f.token}-${f.sequence}@example.com`;
  const [{ id }] = await sql(`INSERT INTO app_user (first_name, last_name, email, role, password_hash)
    VALUES ($1, $2, $3, $4, $5) RETURNING id`, [firstName, lastName, email, role, passwordHash]);
  f.users.push(id);
  return { id, firstName, lastName, email, role };
}

function hike(f, details = {}) {
  const label = `${++f.sequence} ${f.token}`;
  return {
    start: null,
    destination: `Summit ${label}`,
    route: `Ridge path ${label}`,
    passagePoints: [],
    ...details,
  };
}

const ownerDto = ({ id, firstName, lastName }) => ({ id, firstName, lastName });
const ownerName = ({ firstName, lastName }) => `${firstName} ${lastName}`;
const activeDto = (registration, owner) => ({ ...registration, hiker: ownerDto(owner) });

async function seed(f, { departure = f.now - HOUR, back = f.now + HOUR, ...details } = {}, owner) {
  const hiker = owner ?? await createUser(f);
  const data = hike(f, { departureAt: local(departure), returnAt: local(back), ...details });
  const [{ id }] = await sql(`INSERT INTO hike (hiker_id, start_point, destination, route, passage_points, departure_at, return_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`, [hiker.id, data.start, data.destination, data.route,
    data.passagePoints, new Date(departure), new Date(back)]);
  return activeDto({ id, ...data }, hiker);
}

const stored = (f) => sql('SELECT * FROM hike WHERE hiker_id = ANY($1::integer[]) ORDER BY id', [f.users]);
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const heading = (scope, name) => scope.getByRole('heading', { name, exact: true });
const text = (scope, value) => scope.getByText(value, { exact: true });
const refreshButton = (page) => button(page, 'Refresh');
const main = (page) => page.getByRole('main');
const activeLink = (page) => page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Active hikes', exact: true });
const activeList = (page) => page.getByRole('list', { name: 'Active hikes', exact: true });
const cardName = (h) => `${ownerName(h.hiker)}, hike to ${h.destination}`;
const activeCard = (page, h) => activeList(page).getByRole('listitem', { name: cardName(h), exact: true });
const plannedRoute = (card) => card.getByRole('list', { name: 'Planned route', exact: true });
const passages = (card) => card.getByRole('list', { name: 'Passage points', exact: true });
const toggle = (card, count, expanded = false) => button(card, `${expanded ? 'Hide' : 'Show'} ${count} passage ${count === 1 ? 'point' : 'points'}`);

const isRequest = (request, path = ACTIVE_API, method = 'GET') =>
  new URL(request.url()).pathname === path && request.method() === method;
const responseFor = (page, path = ACTIVE_API, method = 'GET') =>
  page.waitForResponse((response) => isRequest(response.request(), path, method));

async function json(response, status = 200) {
  expect(response.status(), await response.text()).toBe(status);
  return response.json();
}

// A hike of the hiker also has its status and the moment it was finished (MH-22) and its party (MH-23).
// None of these tests finishes a hike or gives a party, so it is Planned (In progress when it leaves now),
// not finished and without a party. The other checks compare the hike as before.
const withoutState = (value) => {
  const one = ({ status, finishedAt, partySize, partyMembers, ...hike }) => {
    expect(finishedAt).toBeNull();
    expect(partySize).toBeNull();
    expect(partyMembers).toEqual([]);
    expect(['PLANNED', 'IN_PROGRESS']).toContain(status);
    return hike;
  };
  return Array.isArray(value) ? value.map(one) : one(value);
};

// A hike of the staff list also has its party (MH-23), the phone of the hiker and how late it is (MH-24).
// The fixtures have no party and no phone, and the lateness depends on the time of the run.
const activeOnly = (hikes) => hikes.map(({ partySize, partyMembers, state, minutesLate, hiker, ...hike }) => {
  const { phone, ...owner } = hiker;
  expect(partySize).toBeNull();
  expect(partyMembers).toEqual([]);
  expect(phone).toBeNull();
  expect(['ON_TIME', 'LATE', 'OVERDUE']).toContain(state);
  expect(minutesLate).toBeGreaterThanOrEqual(0);
  return { ...hike, hiker: owner };
});

async function login(page, user) {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  const [response] = await Promise.all([responseFor(page, '/api/auth/login', 'POST'), button(page, 'Log in').click()]);
  expect(await json(response)).toMatchObject({ id: user.id, role: user.role });
  await expect(page).toHaveURL(user.role === 'HIKER' ? /\/book$/ : /\/slots$/);
}

async function openActive(page, { phone = false, via = 'navigation' } = {}) {
  if (via === 'navigation' && phone) await button(page, 'Open menu').click();
  const [response] = await Promise.all([
    responseFor(page),
    via === 'navigation' ? activeLink(page).click() : via === 'reload' ? page.reload() : page.goto(ACTIVE_PAGE),
  ]);
  return activeOnly(await json(response));
}

async function refresh(page, status = 200) {
  const [response] = await Promise.all([responseFor(page), refreshButton(page).click()]);
  const body = await json(response, status);
  return status === 200 ? activeOnly(body) : body;
}

async function assertList(page, expected) {
  await expect(heading(page, 'Active hikes')).toBeVisible();
  if (!expected.length) {
    await expect(heading(page, EMPTY)).toBeVisible();
    await expect(activeList(page)).toHaveCount(0);
    await expect(text(main(page), COUNT)).toHaveCount(0);
  } else {
    const cards = activeList(page).locator(':scope > li');
    await expect(cards).toHaveCount(expected.length);
    for (const [i, h] of expected.entries()) await expect(cards.nth(i)).toHaveAttribute('aria-label', cardName(h));
    // These fixtures have unspecified party sizes and no identified companions.
    const count = expected.length;
    await expect(text(main(page), COUNT)).toHaveText(`${count} ${count === 1 ? 'hike' : 'hikes'} · at least ${count} ${count === 1 ? 'person' : 'people'}`);
    await expect(heading(page, EMPTY)).toHaveCount(0);
  }
  await expect(text(main(page), LOADING)).toHaveCount(0);
}

const noError = (page) => expect(main(page).getByRole('alert')).toHaveCount(0);
const assertUpdated = (page, time) => expect(text(main(page), UPDATE)).toHaveText(`Updated ${local(time).slice(11)}`);
function dayText(date) {
  const day = new Date(`${date}T00:00:00Z`);
  return `${WEEKDAYS[day.getUTCDay()]} ${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]}`;
}

async function assertEndpoints(card, h) {
  const route = plannedRoute(card);
  const rows = route.locator(':scope > li');
  const hutReturn = h.start === null;
  const pointCount = hutReturn ? 3 : 2;
  const destination = rows.nth(hutReturn ? -2 : -1);
  await expect(rows).toHaveCount(pointCount + (h.passagePoints.length ? 1 : 0));
  await expect(text(rows.first(), 'Starting point')).toBeVisible();
  await expect(text(rows.first(), h.start ?? HUT)).toBeVisible();
  await expect(text(destination, 'Hike destination')).toBeVisible();
  await expect(text(destination, h.destination)).toBeVisible();
  if (hutReturn) {
    await expect(text(rows.last(), 'Return point')).toBeVisible();
    await expect(text(rows.last(), HUT)).toBeVisible();
  } else {
    await expect(text(route, 'Return point')).toHaveCount(0);
  }
}

async function assertCard(page, h) {
  const card = activeCard(page, h);
  await expect(card).toBeVisible();
  await expect(heading(card, ownerName(h.hiker))).toBeVisible();
  await expect(text(card, h.route)).toBeVisible();
  // MH-24: the label of the return box says the state of the hike, no longer "Return".
  const returnBlock = text(card, /^(On time|Late|[1-6] h late)$/).first().locator('..');
  await expect(text(returnBlock, h.returnAt.slice(11))).toBeVisible();
  await expect(text(returnBlock, dayText(h.returnAt.slice(0, 10)))).toBeVisible();
  await expect(text(card, 'Departure')).toBeVisible();
  await expect(card.getByRole('definition')).toHaveText(`${dayText(h.departureAt.slice(0, 10))} · ${h.departureAt.slice(11)}`);
  await assertEndpoints(card, h);
}

async function assertReadOnly(page, hikes) {
  await expect(main(page).getByRole('button', { name: /edit|cancel|finish|complete/i })).toHaveCount(0);
  await expect(main(page).getByRole('link', { name: /edit|cancel|finish|complete/i })).toHaveCount(0);
  for (const h of hikes) {
    const card = activeCard(page, h);
    // The party disclosure is read-only, like the passage-points disclosure.
    await expect(card.getByRole('button', { name: /^Show party members\b/ })).toHaveAttribute('aria-expanded', 'false');
    if (h.passagePoints.length) await expect(toggle(card, h.passagePoints.length)).toBeVisible();
    await expect(card.getByRole('button')).toHaveCount(h.passagePoints.length ? 2 : 1);
  }
}

async function pauseBrowserAt(page, time) {
  await page.clock.install({ time: new Date(time - MINUTE) });
  await page.clock.pauseAt(new Date(time));
}

async function waitPast(instant) {
  // Wait for this real wall-clock condition while the browser clock can stay paused.
  await expect.poll(Date.now, { timeout: Math.max(0, instant - Date.now()) + 5000 }).toBeGreaterThan(instant);
}

async function assertPassageState(card, h, expanded) {
  await assertEndpoints(card, h);
  await expect(toggle(card, h.passagePoints.length, expanded)).toHaveAttribute('aria-expanded', String(expanded));
  if (expanded) {
    await expect(passages(card)).toBeVisible();
    await expect(passages(card).getByRole('listitem')).toHaveText(h.passagePoints);
  } else {
    await expect(card.getByRole('list', { name: 'Passage points', exact: true, includeHidden: true })).toBeHidden();
  }
}

for (const layout of ['desktop', 'phone']) {
  test.describe(layout, () => {
    const phone = layout === 'phone';
    if (phone) {
      const { viewport, deviceScaleFactor, isMobile, hasTouch, userAgent } = devices['Pixel 7'];
      test.use({ viewport, deviceScaleFactor, isMobile, hasTouch, userAgent });
    }

    test('S1 — staff navigation, chronological cards and count survive reload', async ({ page, scenario: f }) => {
      const employee = await createUser(f, 'EMPLOYEE');
      // Start on earlier hut days so all three are eligible at any real time of day.
      const day = addDays(f.today, -1);
      const nextDay = await seed(f, { departure: at(addDays(day, -1), '16:00'), back: at(f.today, '08:00') });
      const afternoon = await seed(f, { departure: at(day, '08:00'), back: at(day, '15:00') });
      const noon = await seed(f, { departure: at(day, '09:00'), back: at(day, '12:00') });
      const expected = [noon, afternoon, nextDay];
      const before = await stored(f);

      await login(page, employee);
      expect(await openActive(page, { phone })).toEqual(expected);
      await assertList(page, expected);
      for (const h of expected) await assertCard(page, h);
      await assertReadOnly(page, expected);
      expect(await openActive(page, { via: 'reload' })).toEqual(expected);
      await assertList(page, expected);
      for (const h of expected) await assertCard(page, h);
      await assertReadOnly(page, expected);
      expect(await stored(f)).toEqual(before);
    });

    test('S6 — route endpoints, independent passage toggles and saved order', async ({ page, scenario: f }) => {
      const employee = await createUser(f, 'EMPLOYEE');
      const zero = await seed(f);
      const one = await seed(f, { back: f.now + 2 * HOUR, passagePoints: ['Colle Basso'] });
      const long = await seed(f, {
        back: f.now + 3 * HOUR, start: 'Pian del Re', passagePoints: [
          'Sentiero delle Sorgenti', 'Colle del Vento', 'Bivacco delle Stelle', 'Pian dei Fiori',
          'Lago Chiaretto', 'Passo dei Larici', 'Forcella Alta', 'Belvedere sul Monviso',
        ],
      });
      const before = await stored(f);

      await login(page, employee);
      expect(await openActive(page, { phone })).toEqual([zero, one, long]);
      const zeroCard = activeCard(page, zero);
      const oneCard = activeCard(page, one);
      const longCard = activeCard(page, long);
      await assertEndpoints(zeroCard, zero);
      await expect(zeroCard.getByRole('button', { name: /passage points?/ })).toHaveCount(0);
      await expect(zeroCard.getByRole('button', { name: /^Show party members\b/ })).toHaveAttribute('aria-expanded', 'false');
      await expect(zeroCard.getByRole('button')).toHaveCount(1);
      await assertPassageState(oneCard, one, false);
      await assertPassageState(longCard, long, false);

      await toggle(longCard, long.passagePoints.length).click();
      await assertPassageState(longCard, long, true);
      await assertPassageState(oneCard, one, false);
      const lastPoint = passages(longCard).getByRole('listitem').last();
      await lastPoint.scrollIntoViewIfNeeded();
      await expect(lastPoint).toBeInViewport();
      const hideLong = toggle(longCard, long.passagePoints.length, true);
      await hideLong.scrollIntoViewIfNeeded();
      await expect(hideLong).toBeInViewport();
      await hideLong.click();
      await assertPassageState(longCard, long, false);
      await expect(toggle(longCard, long.passagePoints.length)).toBeInViewport();

      await toggle(oneCard, 1).click();
      await assertPassageState(oneCard, one, true);
      await assertPassageState(longCard, long, false);
      await toggle(oneCard, 1, true).click();
      await assertPassageState(oneCard, one, false);
      expect(await stored(f)).toEqual(before);
    });
  });
}

for (const variant of ['no registrations', 'future only', 'active and future']) {
  test(`S2 — ${variant}`, async ({ page, scenario: f }) => {
    const employee = await createUser(f, 'EMPLOYEE');
    if (variant !== 'no registrations') await seed(f, { departure: f.now + HOUR, back: f.now + 2 * HOUR });
    const expected = variant === 'active and future'
      ? [await seed(f, { departure: at(addDays(f.today, -1), '16:00') })]
      : [];
    const before = await stored(f);
    await page.clock.setFixedTime(new Date(f.now));
    await login(page, employee);

    // Observe the actual loading render while the real request is pending.
    await page.evaluate(({ loading, empty, error }) => {
      window.activeHikeStates = [];
      new MutationObserver(() => {
        const content = document.querySelector('main')?.textContent ?? '';
        if (content.includes(loading)) {
          window.activeHikeStates.push({ empty: content.includes(empty), error: content.includes(error) });
        }
      }).observe(document.body, { childList: true, characterData: true, subtree: true });
    }, { loading: LOADING, empty: EMPTY, error: ERROR });
    expect(await openActive(page)).toEqual(expected);
    await assertList(page, expected);
    await assertUpdated(page, f.now);
    await noError(page);
    const loadingStates = await page.evaluate(() => window.activeHikeStates);
    expect(loadingStates.length).toBeGreaterThan(0);
    expect(loadingStates.every((state) => !state.empty && !state.error)).toBe(true);
    expect(await stored(f)).toEqual(before);
  });
}

async function registerThroughForm(page, h) {
  const openList = responseFor(page, MY_API);
  await page.getByRole('link', { name: 'My hikes', exact: true }).click();
  expect(await json(await openList)).toEqual([]);
  await button(page, 'Register a hike').click();
  const dialog = page.getByRole('dialog', { name: 'Register a hike', exact: true });
  for (const [label, value] of [['Hike destination', h.destination], ['Route', h.route]]) {
    await dialog.getByRole('textbox', { name: label, exact: true }).fill(value);
  }
  for (const [label, time] of [['Departure', h.departureAt], ['Expected return', h.returnAt]]) {
    await dialog.getByLabel(`${label}, day`, { exact: true }).fill(time.slice(0, 10));
    await button(dialog, `${label}, time`).click();
    const picker = page.getByRole('dialog', { name: `Choose ${label.toLowerCase()} time`, exact: true });
    await picker.getByRole('listbox', { name: `${label} hour`, exact: true }).selectOption(time.slice(11, 13));
    await picker.getByRole('listbox', { name: `${label} minute`, exact: true }).selectOption(time.slice(14));
    await button(picker, 'Done').click();
  }
  for (const [i, point] of h.passagePoints.entries()) {
    await button(dialog, 'Add a passage point').click();
    await dialog.getByRole('textbox', { name: `Passage point ${i + 1}`, exact: true }).fill(point);
  }
  await button(dialog, 'Review hike').click();
  const review = page.getByRole('dialog', { name: 'Check your hike', exact: true });
  await expect(review).toBeVisible();
  await expect(dialog).toBeHidden();
  const [response] = await Promise.all([responseFor(page, MY_API, 'POST'), button(review, 'Register hike').click()]);
  const saved = withoutState(await json(response, 201));
  expect(saved).toEqual({ id: expect.any(Number), ...h });
  await expect(review).toBeHidden();
  await expect(dialog).toBeHidden();
  return saved;
}

// MH-22: My hikes has a tab for each status, so the caller says which one has the hike.
async function myHikePassages(page, h, tab) {
  await page.getByRole('tablist', { name: 'Your hikes' }).getByRole('tab', { name: new RegExp(`^${tab} `) }).click();
  const card = page.getByRole('list', { name: 'Your hikes' }).getByRole('listitem', { name: `Hike to ${h.destination}`, exact: true });
  await expect(card).toBeVisible();
  if (await toggle(card, h.passagePoints.length).isVisible()) await toggle(card, h.passagePoints.length).click();
  await assertPassageState(card, h, true);
  await expect(text(card, h.route)).toBeVisible();
  return passages(card).getByRole('listitem').allTextContents();
}

test('S3 — register through My hikes and observe a separate hike start on Refresh', async ({ page, browser, baseURL, scenario: f }) => {
  test.setTimeout(TRANSITION_TIMEOUT);
  const employee = await createUser(f, 'EMPLOYEE');
  const owner = await createUser(f);
  const comparison = await seed(f, { back: f.now + 3 * HOUR });
  const futureDay = addDays(f.today, 1);
  const draft = hike(f, {
    departureAt: `${futureDay}T10:05`, returnAt: `${futureDay}T12:00`,
    passagePoints: ['Forcella Alta', 'Lago Chiaretto'],
  });
  const hikerContext = await browser.newContext({ baseURL, timezoneId: ZONE });
  try {
    const hikerPage = await hikerContext.newPage();
    await login(hikerPage, owner);
    await pauseBrowserAt(page, f.now);
    await login(page, employee);
    f.registrationMail = { email: owner.email, destination: draft.destination };
    const saved = await registerThroughForm(hikerPage, draft);
    const futurePoints = await myHikePassages(hikerPage, saved, 'Planned');

    const departure = Date.now() + REAL_TIME_MARGIN;
    const { hiker, ...starting } = await seed(f, {
      departure, passagePoints: ['Colle Basso', 'Pian dei Fiori'],
    }, owner);
    const [myHikes] = await Promise.all([responseFor(hikerPage, MY_API), hikerPage.reload()]);
    expect(withoutState(await json(myHikes))).toEqual([starting, saved]);
    const startingPoints = await myHikePassages(hikerPage, starting, 'Planned');
    const before = await stored(f);
    expect(before).toHaveLength(3);

    expect(await openActive(page)).toEqual([comparison]);
    await assertList(page, [comparison]);
    // Staff's browser can show a date after the form registration's departure
    // while the real backend still excludes both future rows.
    const browserTime = at(futureDay, '10:06');
    await page.clock.setFixedTime(new Date(browserTime));
    expect(await refresh(page)).toEqual([comparison]);
    expect(Date.now(), 'The real backend answered before the fixture departure').toBeLessThan(departure);
    await assertList(page, [comparison]);
    await assertUpdated(page, browserTime);

    await waitPast(departure);
    const active = activeDto(starting, hiker);
    expect(await refresh(page)).toEqual([active, comparison]);
    await assertList(page, [active, comparison]);
    await assertCard(page, active);
    const card = activeCard(page, active);
    await toggle(card, startingPoints.length).click();
    await expect(passages(card).getByRole('listitem')).toHaveText(startingPoints);

    expect(await refresh(page)).toEqual([active, comparison]);
    await assertList(page, [active, comparison]);
    const [reloaded] = await Promise.all([responseFor(hikerPage, MY_API), hikerPage.reload()]);
    expect(withoutState(await json(reloaded))).toEqual([starting, saved]);
    expect(await myHikePassages(hikerPage, saved, 'Planned')).toEqual(futurePoints);
    expect(await myHikePassages(hikerPage, starting, 'In progress')).toEqual(startingPoints);
    expect(await stored(f)).toEqual(before);
  } finally {
    await hikerContext.close();
  }
});

test('S4 — an unfinished earlier-day hike stays listed before and after its real return time', async ({ page, scenario: f }) => {
  test.setTimeout(TRANSITION_TIMEOUT);
  const employee = await createUser(f, 'EMPLOYEE');
  await pauseBrowserAt(page, f.now);
  await login(page, employee);
  const later = await seed(f);
  const returnTime = Date.now() + REAL_TIME_MARGIN;
  const earlier = await seed(f, { departure: at(addDays(f.today, -1), '16:00'), back: returnTime });
  const expected = [earlier, later];
  const before = await stored(f);

  expect(await openActive(page)).toEqual(expected);
  await assertList(page, expected);
  expect(await refresh(page)).toEqual(expected);
  expect(Date.now(), 'The real backend answered before the expected return').toBeLessThan(returnTime);
  await assertCard(page, earlier);
  expect(await stored(f)).toEqual(before);

  await waitPast(returnTime);
  expect(await refresh(page)).toEqual(expected);
  await assertList(page, expected);
  await assertCard(page, earlier);
  expect(await stored(f)).toEqual(before);
});

test('S5 — browser polls on the five-minute marks observe real departures', async ({ page, scenario: f }) => {
  test.setTimeout(POLLING_TIMEOUT);
  const employee = await createUser(f, 'EMPLOYEE');
  await pauseBrowserAt(page, f.now);
  // Record browser dispatch times and delegate every request unchanged.
  await page.addInitScript((path) => {
    const fetch = window.fetch.bind(window);
    window.activeHikeRequestTimes = [];
    window.fetch = (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input, location.href);
      const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
      if (url.pathname === path && method === 'GET') window.activeHikeRequestTimes.push(Date.now());
      return fetch(input, init);
    };
  }, ACTIVE_API);
  await login(page, employee);
  await page.bringToFront();
  const a = await seed(f, { back: f.now + 3 * HOUR });
  // Seed the real departures once. Observe them seconds apart while advancing
  // the paused browser through the two five-minute scheduler intervals.
  const firstDeparture = Date.now() + REAL_TIME_MARGIN;
  const secondDeparture = firstDeparture + REAL_TIME_MARGIN;
  const b = await seed(f, { departure: firstDeparture });
  const c = await seed(f, { departure: secondDeparture, back: f.now + 2 * HOUR });
  const before = await stored(f);
  expect(await openActive(page)).toEqual([a]);
  expect(Date.now(), 'The real backend answered before the first departure').toBeLessThan(firstDeparture);
  await assertList(page, [a]);
  await assertUpdated(page, f.now);
  const requestTimes = () => page.evaluate(() => window.activeHikeRequestTimes);
  const initialRequests = await requestTimes();
  expect(initialRequests.length).toBeGreaterThan(0);
  expect(new Set(initialRequests)).toEqual(new Set([f.now]));

  let visible = [a];
  let updated = f.now;
  const times = [...initialRequests];
  // MH-24: the list reloads on the clock, 5 seconds after :00, :05, :10…, no longer 5 minutes after it opened.
  const firstPoll = f.now + POLL - ((f.now - 5000) % POLL);
  for (const [boundary, departure, expected] of [[firstPoll, firstDeparture, [b, a]], [firstPoll + POLL, secondDeparture, [b, c, a]]]) {
    await page.clock.runFor(boundary - updated - 1);
    await waitPast(departure);
    expect(await requestTimes()).toEqual(times);
    await assertList(page, visible);
    await assertUpdated(page, updated);

    const [response] = await Promise.all([responseFor(page), page.clock.runFor(1)]);
    expect(activeOnly(await json(response))).toEqual(expected);
    if (departure === firstDeparture) {
      expect(Date.now(), 'The first real poll answered before the second departure').toBeLessThan(secondDeparture);
    }
    times.push(boundary);
    expect(await requestTimes()).toEqual(times);
    await assertList(page, expected);
    await assertUpdated(page, boundary);
    visible = expected;
    updated = boundary;
  }
  expect(await stored(f)).toEqual(before);
});

async function failActiveLoad(page, run) {
  const matches = (url) => url.pathname === ACTIVE_API;
  const failure = Promise.withResolvers();
  const handle = async (route) => {
    if (!isRequest(route.request())) return route.fallback();
    await failure.promise;
    await route.fulfill({ status: 503, json: { message: 'E2E simulated service failure' } });
  };
  await page.route(matches, handle);
  try {
    await run(failure.resolve);
  } finally {
    failure.resolve();
    await page.unroute(matches, handle);
  }
}

const assertAlert = (page) => expect(main(page).getByRole('alert')).toHaveText(ERROR);

test('S7 — initial loading, failure feedback and first successful update', async ({ page, scenario: f }) => {
  const employee = await createUser(f, 'EMPLOYEE');
  await pauseBrowserAt(page, f.now);
  await login(page, employee);

  await failActiveLoad(page, async (fail) => {
    const answer = responseFor(page);
    await activeLink(page).click();
    await expect(text(main(page), LOADING)).toBeVisible();
    await expect(heading(page, EMPTY)).toHaveCount(0);
    await expect(activeList(page)).toHaveCount(0);
    await noError(page);
    await expect(text(main(page), UPDATE)).toHaveCount(0);
    // StrictMode can issue two GETs on entry. Fail both for this initial load.
    fail();
    await json(await answer, 503);
    await assertAlert(page);
  });
  await expect(text(main(page), LOADING)).toHaveCount(0);
  await expect(heading(page, EMPTY)).toHaveCount(0);
  await expect(activeList(page)).toHaveCount(0);
  await expect(text(main(page), UPDATE)).toHaveCount(0);
  await expect(refreshButton(page)).toBeEnabled();

  const available = await seed(f);
  await page.clock.runFor(MINUTE);
  expect(await refresh(page)).toEqual([available]);
  await assertList(page, [available]);
  await assertUpdated(page, f.now + MINUTE);
  await noError(page);
});

for (const mode of ['manual', 'automatic']) {
  test(`S7 — ${mode} refresh failure retains the list and recovers with new data`, async ({ page, scenario: f }) => {
    const employee = await createUser(f, 'EMPLOYEE');
    const earlier = await seed(f);
    const later = await seed(f, { back: f.now + 3 * HOUR });
    const initial = [earlier, later];
    const failureDelay = mode === 'manual' ? MINUTE : POLL;
    await pauseBrowserAt(page, f.now);
    await login(page, employee);
    await page.bringToFront();
    expect(await openActive(page)).toEqual(initial);
    await assertList(page, initial);
    await assertUpdated(page, f.now);

    await failActiveLoad(page, async (fail) => {
      fail();
      if (mode === 'manual') {
        await page.clock.runFor(failureDelay);
        await refresh(page, 503);
      } else {
        const [response] = await Promise.all([responseFor(page), page.clock.runFor(failureDelay)]);
        await json(response, 503);
      }
      await assertAlert(page);
    });
    await assertList(page, initial);
    await assertUpdated(page, f.now);
    await expect(refreshButton(page)).toBeEnabled();

    const newlyAvailable = await seed(f, { back: f.now + 2 * HOUR });
    const recovered = [earlier, newlyAvailable, later];
    const recoveredTime = f.now + failureDelay + MINUTE;
    await page.clock.runFor(MINUTE);
    expect(await refresh(page)).toEqual(recovered);
    await assertList(page, recovered);
    await assertUpdated(page, recoveredTime);
    await noError(page);
  });
}

async function privateHikes(f) {
  const nearby = await seed(f, { passagePoints: ['Private waypoint west'] });
  const distant = await seed(f, { back: f.now + 2 * HOUR, passagePoints: ['Private waypoint east'] });
  return [nearby, distant];
}

async function assertPrivateUIHidden(page, hikes) {
  await expect(heading(page, 'Active hikes')).toHaveCount(0);
  await expect(activeList(page)).toHaveCount(0);
  await expect(page.getByText(COUNT)).toHaveCount(0);
  for (const h of hikes) {
    for (const value of [ownerName(h.hiker), h.destination, h.route, ...h.passagePoints]) {
      await expect(text(page, value)).toHaveCount(0);
    }
  }
}

function assertPrivateAPIHidden(body, hikes) {
  expect(body).toEqual({ error: expect.any(String), message: expect.any(String) });
  const serialized = JSON.stringify(body);
  for (const h of hikes) {
    for (const value of [ownerName(h.hiker), h.hiker.lastName, h.destination, h.route, ...h.passagePoints]) {
      expect(serialized).not.toContain(value);
    }
  }
}

for (const role of ['EMPLOYEE', 'WARDEN']) {
  test(`S8 — ${role.toLowerCase()} can navigate, open the direct route and read the authorized list`, async ({ page, scenario: f }) => {
    const staff = await createUser(f, role);
    const expected = await privateHikes(f);
    await login(page, staff);
    await expect(activeLink(page)).toBeVisible();
    expect(await openActive(page)).toEqual(expected);
    await assertList(page, expected);
    expect(await openActive(page, { via: 'direct' })).toEqual(expected);
    await assertList(page, expected);
    for (const h of expected) await assertCard(page, h);
    await assertReadOnly(page, expected);
    expect(activeOnly(await json(await page.request.get(ACTIVE_API)))).toEqual(expected);
  });
}

for (const audience of ['hiker', 'visitor']) {
  test(`S8 — ${audience} cannot open the staff page or read its data`, async ({ page, scenario: f }) => {
    const hikes = await privateHikes(f);
    if (audience === 'hiker') {
      await login(page, await createUser(f));
      await expect(page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'My hikes' })).toBeVisible();
    } else {
      await page.goto('/');
      await expect(page.getByRole('link', { name: 'Log in', exact: true })).toBeVisible();
    }
    await expect(activeLink(page)).toHaveCount(0);
    await page.goto(ACTIVE_PAGE);
    if (audience === 'hiker') {
      await expect(heading(page, 'Staff only')).toBeVisible();
    } else {
      await expect(page).toHaveURL(/\/login$/);
      await expect(heading(page, 'Log in')).toBeVisible();
    }
    await assertPrivateUIHidden(page, hikes);
    const body = await json(await page.request.get(ACTIVE_API), audience === 'hiker' ? 403 : 401);
    assertPrivateAPIHidden(body, hikes);
  });
}

test('S8 — an invalidated employee session loses the previously loaded private list', async ({ page, context, scenario: f }) => {
  const employee = await createUser(f, 'EMPLOYEE');
  const hikes = await privateHikes(f);
  await pauseBrowserAt(page, f.now);
  await login(page, employee);
  expect(await openActive(page)).toEqual(hikes);
  await assertList(page, hikes);
  await assertCard(page, hikes[0]);
  const before = await context.cookies();
  expect(before.some(({ name }) => name === 'sid')).toBe(true);
  const removed = await sql('DELETE FROM session WHERE user_id = $1 RETURNING user_id', [employee.id]);
  expect(removed).toEqual([{ user_id: employee.id }]);

  const [response] = await Promise.all([responseFor(page), refreshButton(page).click()]);
  const sentCookie = await response.request().headerValue('cookie');
  const sid = before.find(({ name }) => name === 'sid');
  expect(sentCookie?.split('; ').includes(`sid=${sid.value}`)).toBe(true);
  assertPrivateAPIHidden(await json(response, 401), hikes);
  await expect(page).toHaveURL(/\/login$/);
  await expect(heading(page, 'Log in')).toBeVisible();
  await expect(text(page, 'Log in to see the active hikes.')).toBeVisible();
  await assertPrivateUIHidden(page, hikes);
});
