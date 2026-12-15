// MH-24 acceptance coverage from docs/e2e-definitions/MH-24-identify-overdue-hikers-e2e-scenarios.md.
// The browser clock drives only S2 and S6. PostgreSQL and the running server always use real time.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { expect, test as base } from '@playwright/test';
import { clock } from '../../server/src/clock.js';

const requireServer = createRequire(new URL('../../server/package.json', import.meta.url));
const envFile = new URL('../../server/.env', import.meta.url);
const fileEnv = existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')) : {};
const ZONE = process.env.HUT_TIME_ZONE ?? fileEnv.HUT_TIME_ZONE ?? 'Europe/Rome';
const MAILPIT = process.env.MAILPIT_URL?.replace(/\/+$/, '');
const BASE_URL = 'http://localhost:5173';
const PASSWORD = 'quota-e2e-mh24';
const ALERT_API = '/api/staff/hike-alerts';
const ACTIVE_API = '/api/staff/hikes/active';
const MY_API = '/api/hikes';
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const POLL = 5 * MINUTE;
const POLL_OFFSET = 5_000;
const CHECK_TIMEOUT = 75_000;
const UI_TIMEOUT = MINUTE + 50 * Number(process.env.PW_SLOWMO ?? 0);
const PHONE = { width: 390, height: 844 };
const EMPTY_ALERTS = { overdue: [], returned: [] };
const OVERDUE_TEXT = 'Not back 2 hours or more after the expected time.';
const RETURNED_TEXT = 'The emergency is solved: you can stop any safety procedure you have started.';
const HUT_HEADING = 'A table waits at the top.';
const BACK_SAFELY = /^I’m back safely/;
const DIDNT_LEAVE = /^I didn’t leave/;
const STATES = {
  ON_TIME: { badge: 'On time', colour: 'rgb(31, 107, 59)' },
  LATE: { badge: 'Late', colour: 'rgb(133, 88, 0)' },
  OVERDUE: { badge: 'Overdue', colour: 'rgb(163, 39, 30)' },
};

let pool;
let passwordHash;
const sql = async (query, params) => (await pool.query(query, params)).rows;
const databaseName = (url) => decodeURIComponent(new URL(url).pathname.slice(1));
const local = (time) => clock.localDateTime(time, ZONE);
const timeOf = (time) => local(time).slice(11, 16);
const hikerName = ({ owner }) => `${owner.firstName} ${owner.lastName}`;

async function validateEnvironment(request) {
  const url = process.env.E2E_DATABASE_URL;
  expect(url, 'Set E2E_DATABASE_URL to a dedicated, migrated PostgreSQL database').toBeTruthy();
  expect(new URL(url).protocol).toMatch(/^postgres(?:ql)?:$/);
  const name = databaseName(url);
  expect(name, 'Use a database named for E2E or tests').toMatch(/(?:^|[-_])(?:e2e|test)(?:$|[-_])/i);
  expect(name, 'Do not use a development or production database').not.toMatch(/(?:^|[-_])(?:dev|development|prod|production)(?:$|[-_])/i);
  const inherited = process.env.DATABASE_URL === url ? undefined : process.env.DATABASE_URL;
  for (const other of [fileEnv.DATABASE_URL, inherited].filter(Boolean)) {
    expect(name, 'Do not use the configured application database').not.toBe(databaseName(other));
  }
  expect(process.env.NODE_ENV ?? fileEnv.NODE_ENV ?? '', 'Run the server in development E2E mode').not.toMatch(/^(test|production)$/);
  const clientDir = new URL('../../client/', import.meta.url);
  const { loadEnv } = createRequire(new URL('package.json', clientDir))('vite');
  const clientEnv = loadEnv('development', fileURLToPath(clientDir));
  expect(clientEnv.VITE_HUT_TIME_ZONE ?? 'Europe/Rome', 'Match the frontend and backend hut time zones').toBe(ZONE);
  expect(MAILPIT, 'Set MAILPIT_URL for real MH-24 email delivery').toBeTruthy();
  expect(process.env.SMTP_HOST ?? fileEnv.SMTP_HOST, 'Point SMTP_HOST and SMTP_PORT at Mailpit').toBeTruthy();
  expect(Number(process.env.SMTP_PORT ?? fileEnv.SMTP_PORT), 'Set the Mailpit SMTP_PORT').toBeGreaterThan(0);
  const info = await request.get(`${MAILPIT}/api/v1/info`);
  expect(info.ok(), 'Mailpit API must be reachable').toBe(true);
  return { url, name };
}

async function transaction(run) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await run(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function deleteFixtures(f) {
  if (!f.users.length) return;
  await transaction(async (client) => {
    // hike_alert cascades from hike. The hike and sessions must be gone before the users.
    await client.query('DELETE FROM hike WHERE hiker_id = ANY($1::integer[])', [f.users]);
    await client.query('DELETE FROM session WHERE user_id = ANY($1::integer[])', [f.users]);
    await client.query('DELETE FROM app_user WHERE id = ANY($1::integer[])', [f.users]);
  });
}

async function scenarioMail(request, f) {
  const found = await request.get(`${MAILPIT}/api/v1/search`, {
    params: { query: `subject:"${f.token}"`, limit: 100 },
  });
  expect(found.ok(), await found.text()).toBe(true);
  const { messages } = await found.json();
  return (messages ?? []).filter(({ Subject }) => Subject.includes(f.token));
}

async function deleteMail(request, f) {
  const ids = [...new Set((await scenarioMail(request, f)).map(({ ID }) => ID))];
  if (!ids.length) return;
  expect(ids.every((id) => typeof id === 'string' && /^[A-Za-z0-9_-]+$/.test(id)), 'Mailpit returned an invalid ID').toBe(true);
  const removed = await request.delete(`${MAILPIT}/api/v1/messages`, { data: { IDs: ids } });
  expect(removed.ok(), await removed.text()).toBe(true);
}

const test = base.extend({
  scenario: async ({ request }, use, testInfo) => {
    expect(testInfo.config.workers, 'Use one worker because the alerts span all fixture owners').toBe(1);
    const f = { token: randomUUID(), sequence: 0, users: [], contexts: [], now: Date.now() };
    // Include unrelated hikes that could become overdue during the longest test.
    const unrelated = await sql(`SELECT id FROM hike
      WHERE finished_at IS NULL AND return_at <= $1 LIMIT 1`, [new Date(f.now - 2 * HOUR + 4 * CHECK_TIMEOUT + UI_TIMEOUT)]);
    expect(unrelated, 'Unrelated hikes could raise alerts. Use a clean, dedicated E2E database.').toEqual([]);
    expect(await sql('SELECT id FROM hike_alert LIMIT 1'), 'The dedicated E2E database must start without alerts').toEqual([]);
    try {
      await use(f);
    } finally {
      try {
        await Promise.all(f.contexts.map((context) => context.close()));
      } finally {
        try {
          await deleteFixtures(f);
        } finally {
          await deleteMail(request, f);
        }
      }
    }
  },
});

test.use({ timezoneId: ZONE });
test.beforeAll(async ({ request }) => {
  const { url, name } = await validateEnvironment(request);
  const { Pool } = requireServer('pg');
  pool = new Pool({ connectionString: url });
  const [connected] = await sql(`SELECT current_database() AS name,
    to_regclass('hike_alert') IS NOT NULL AS migrated`);
  expect(connected.name).toBe(name);
  expect(connected.migrated, 'Apply the repository migrations to E2E_DATABASE_URL').toBe(true);
  const { hash } = await import('../../server/src/passwordHasher.js');
  passwordHash = await hash(PASSWORD);
});
test.afterAll(async () => { if (pool) await pool.end(); });

async function createUser(f, role = 'HIKER', label = 'Hiker') {
  const firstName = `${label} ${++f.sequence}`;
  const lastName = `MH24 ${f.token}`;
  const email = `mh24-${f.token}-${f.sequence}@example.com`;
  const [{ id }] = await sql(`INSERT INTO app_user (first_name, last_name, email, role, password_hash)
    VALUES ($1, $2, $3, $4, $5) RETURNING id`, [firstName, lastName, email, role, passwordHash]);
  f.users.push(id);
  return { id, firstName, lastName, email, role };
}

// Every delay is relative to the real host clock. Seeded alerts are already marked as emailed.
async function seed(f, ...fixtures) {
  const hikes = [];
  for (const { owner, delay, label = 'Summit', level, returnedMinutesAgo, long = false } of fixtures) {
    hikes.push({
      owner: owner ?? await createUser(f, 'HIKER', long ? 'Alessandra Valentina Maria Giovanna Elisabetta' : label),
      delay, level, returnedMinutesAgo,
      destination: `${long ? 'Panoramic ridge above the northern lakes and the glacier refuge' : label} ${f.token}`,
    });
  }
  const now = Date.now();
  return transaction(async (client) => {
    for (const h of hikes) {
      h.back = now - h.delay * MINUTE;
      // Start before now even when the expected return is in the future.
      h.departure = Math.min(now, h.back) - HOUR;
      h.finished = h.returnedMinutesAgo === undefined ? null : now - h.returnedMinutesAgo * MINUTE;
      const { rows: [{ id }] } = await client.query(`INSERT INTO hike
        (hiker_id, destination, route, departure_at, return_at, finished_at)
        VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`, [h.owner.id, h.destination, `Ridge path ${f.token}`,
        new Date(h.departure), new Date(h.back), h.finished === null ? null : new Date(h.finished)]);
      h.id = id;
      if (h.level !== undefined) {
        const raised = new Date(h.finished === null ? now : h.back + h.level * HOUR);
        await client.query(`INSERT INTO hike_alert (hike_id, kind, hours_late, created_at, emailed_at)
          VALUES ($1, 'OVERDUE', $2, $3, $3)`, [id, h.level, raised]);
      }
      if (h.finished !== null) {
        const raised = new Date(h.finished + MINUTE);
        await client.query(`INSERT INTO hike_alert (hike_id, kind, created_at, emailed_at)
          VALUES ($1, 'RETURNED', $2, $2)`, [id, raised]);
      }
    }
    return hikes;
  });
}

async function shiftHike(hike, earlier) {
  const departure = hike.departure - earlier;
  const back = hike.back - earlier;
  const updated = await sql('UPDATE hike SET departure_at = $2, return_at = $3 WHERE id = $1 RETURNING id',
    [hike.id, new Date(departure), new Date(back)]);
  expect(updated).toEqual([{ id: hike.id }]);
  Object.assign(hike, { departure, back });
}

async function requireCleanActiveList() {
  const unrelated = await sql(`SELECT id FROM hike
    WHERE finished_at IS NULL AND departure_at <= $1 LIMIT 1`, [new Date(Date.now() + UI_TIMEOUT)]);
  expect(unrelated, 'Unrelated hikes could affect the Active hikes list. Use a clean, dedicated E2E database.').toEqual([]);
}

const storedAlerts = (hike) => sql(`SELECT kind, hours_late, emailed_at FROM hike_alert
  WHERE hike_id = $1 ORDER BY kind, hours_late`, [hike.id]);
const overdue = (hours_late) => ({ kind: 'OVERDUE', hours_late });
const returned = { kind: 'RETURNED', hours_late: null };
const mailAbout = async (request, f, hike) => (await scenarioMail(request, f))
  .filter(({ Subject }) => Subject.includes(hikerName(hike)));
const overdueSubject = (hike, level) => `${level === 6 ? 'Last alert' : 'Overdue hiker'}: ${hikerName(hike)} (${level} h late)`;
const returnedSubject = (hike) => `Hiker returned: ${hikerName(hike)}`;

async function assertMail(request, f, hike, warden, subjects) {
  const messages = await mailAbout(request, f, hike);
  expect(messages.map(({ Subject }) => Subject).sort()).toEqual([...subjects].sort());
  const wardens = (await sql("SELECT email FROM app_user WHERE role = 'WARDEN' ORDER BY email")).map(({ email }) => email);
  for (const { To, Cc, Bcc } of messages) {
    const recipients = To.map(({ Address }) => Address.toLowerCase());
    expect(recipients).toContain(warden.email);
    expect(recipients.sort()).toEqual(wardens);
    expect([...(Cc ?? []), ...(Bcc ?? [])]).toEqual([]);
  }
}

async function waitForCheck(request, f, deliveries) {
  // The emailed marker follows the SMTP send. For a sentinel it also follows processing
  // the target's alerts, since each check raises all rows first and sends by hike ID.
  await expect.poll(async () => Promise.all(deliveries.map(async ({ hike, alert, subject }) => ({
    emailed: (await storedAlerts(hike)).some((row) => row.kind === alert.kind
      && row.hours_late === alert.hours_late && row.emailed_at !== null),
    delivered: (await mailAbout(request, f, hike)).some(({ Subject }) => Subject === subject),
  }))), { timeout: CHECK_TIMEOUT, message: 'The scheduled check saves the alerts and delivers their emails to Mailpit' })
    .toEqual(deliveries.map(() => ({ emailed: true, delivered: true })));
}

async function waitForOverdue(request, f, warden, hike, levels) {
  const newest = levels.at(-1);
  await waitForCheck(request, f, [{ hike, alert: overdue(newest), subject: overdueSubject(hike, newest) }]);
  await assertNotifications(request, f, warden, hike, levels);
}

async function assertNotifications(request, f, warden, hike, levels, hasReturned = false) {
  const alerts = levels.map(overdue);
  const subjects = levels.map((level) => overdueSubject(hike, level));
  if (hasReturned) {
    alerts.push(returned);
    subjects.push(returnedSubject(hike));
  }
  expect(await storedAlerts(hike)).toEqual(alerts.map((alert) => ({ ...alert, emailed_at: expect.any(Date) })));
  await assertMail(request, f, hike, warden, subjects);
}

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const heading = (scope, name) => scope.getByRole('heading', { name, exact: true });
const link = (scope, name) => scope.getByRole('link', { name, exact: true });
const text = (scope, value) => scope.getByText(value, { exact: true });
const dialogByTitle = (page, name) => page.getByRole('dialog', { name, exact: true });
const alertDialogs = (page) => page.getByRole('dialog', { name: /^(Overdue hikers?|Hiker returned)$/ });
const activeList = (page) => page.getByRole('list', { name: 'Active hikes', exact: true });
const cardName = (hike) => `${hikerName(hike)}, hike to ${hike.destination}`;
const activeCard = (page, hike) => activeList(page).getByRole('listitem', { name: cardName(hike), exact: true });
const matchesRequest = (request, path, method = 'GET') => new URL(request.url()).pathname === path && request.method() === method;
const responseFor = (page, path = ALERT_API, method = 'GET') =>
  page.waitForResponse((response) => matchesRequest(response.request(), path, method));

async function json(response, status = 200) {
  expect(response.status(), await response.text()).toBe(status);
  return response.json();
}

async function newPage(f, browser) {
  const context = await browser.newContext({ baseURL: BASE_URL, timezoneId: ZONE });
  f.contexts.push(context);
  return context.newPage();
}

async function login(page, user) {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  const [response] = await Promise.all([responseFor(page, '/api/auth/login', 'POST'), button(page, 'Log in').click()]);
  expect(await json(response)).toMatchObject({ id: user.id, role: user.role });
  await expect(page).toHaveURL(user.role === 'HIKER' ? /\/book$/ : /\/slots$/);
}

async function logout(page) {
  await button(page, 'Log out').click();
  const [response] = await Promise.all([
    responseFor(page, '/api/auth/logout', 'POST'), button(dialogByTitle(page, 'Log out?'), 'Log out').click(),
  ]);
  expect(response.status()).toBe(204);
  await expect(page).toHaveURL(`${BASE_URL}/`);
  await expect(link(page, 'Log in')).toBeVisible();
}

async function readAlerts(page, action) {
  const [response] = await Promise.all([responseFor(page), action()]);
  return json(response);
}

async function loginWithoutAlerts(page, user) {
  expect(await readAlerts(page, () => login(page, user))).toEqual(EMPTY_ALERTS);
  await expect(alertDialogs(page)).toHaveCount(0);
}

async function becomeVisible(page) {
  // Playwright may leave a tab in the background. Dispatch the visible transition in that tab.
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    try {
      document.dispatchEvent(new Event('visibilitychange'));
    } finally {
      delete document.visibilityState;
    }
  });
}

const checkAlerts = (page) => readAlerts(page, () => becomeVisible(page));

async function pauseBrowserAt(page, time) {
  await page.clock.install({ time: new Date(time - MINUTE) });
  await page.clock.pauseAt(new Date(time));
  await page.addInitScript((path) => {
    window.hikeAlertRequestTimes = [];
    const fetch = window.fetch;
    window.fetch = (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input, location.origin);
      const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
      if (url.pathname === path && method === 'GET') window.hikeAlertRequestTimes.push(Date.now());
      return fetch(input, init);
    };
  }, ALERT_API);
}

// Network responses are observed before reading the UI. Give an unchanged UI a render turn too.
const renderAfterResponse = (page) => page.evaluate(() => new Promise((resolve) => {
  requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
}));

async function expectOverdue(page, entries, { onActive = false } = {}) {
  const dialog = dialogByTitle(page, entries.length === 1 ? 'Overdue hiker' : 'Overdue hikers');
  await expect(dialog).toBeVisible();
  await expect(alertDialogs(page)).toHaveCount(1);
  await expect(text(dialog, OVERDUE_TEXT)).toBeVisible();
  const rows = dialog.getByRole('list').getByRole('listitem');
  await expect(rows).toHaveCount(entries.length);
  for (const [index, [hike, level]] of entries.entries()) {
    const row = rows.nth(index);
    await expect(text(row, hikerName(hike))).toBeVisible();
    await expect(text(row, `${hike.destination} · back by ${timeOf(hike.back)}`)).toBeVisible();
    await expect(text(row, level === 6 ? '6 h · last alert' : `${level} h late`)).toBeVisible();
  }
  await expect(button(dialog, 'Close')).toBeVisible();
  if (onActive) await expect(button(dialog, 'View active hikes')).toHaveCount(0);
  else await expect(button(dialog, 'View active hikes')).toBeVisible();
  return dialog;
}

async function expectReturned(page, hikes) {
  const dialog = dialogByTitle(page, 'Hiker returned');
  await expect(dialog).toBeVisible();
  await expect(alertDialogs(page)).toHaveCount(1);
  await expect(text(dialog, RETURNED_TEXT)).toBeVisible();
  const rows = dialog.getByRole('list').getByRole('listitem');
  await expect(rows).toHaveCount(hikes.length);
  for (const [index, hike] of hikes.entries()) {
    const row = rows.nth(index);
    await expect(text(row, hikerName(hike))).toBeVisible();
    await expect(text(row, `${hike.destination} · back at ${timeOf(hike.finished)}`)).toBeVisible();
    await expect(text(row, 'Safe')).toBeVisible();
  }
  await expect(dialog.getByRole('button')).toHaveAccessibleName('Close');
  return dialog;
}

async function closeAlert(page, dialog = alertDialogs(page)) {
  await button(dialog, 'Close').click();
  await expect(alertDialogs(page)).toHaveCount(0);
}

async function openActive(page, control = link(page, 'Active hikes')) {
  const [response] = await Promise.all([responseFor(page, ACTIVE_API), control.click()]);
  const hikes = await json(response);
  await expect(heading(page, 'Active hikes')).toBeVisible();
  return hikes;
}

async function expectActiveOrder(page, hikes) {
  const cards = activeList(page).locator(':scope > li');
  await expect(cards).toHaveCount(hikes.length);
  for (const [index, hike] of hikes.entries()) await expect(cards.nth(index)).toHaveAttribute('aria-label', cardName(hike));
}

async function expectState(page, hike, state, delay, checkColour = false) {
  const { badge, colour } = STATES[state];
  const card = activeCard(page, hike);
  await expect(card).toBeVisible();
  const headingRow = heading(card, hikerName(hike)).locator('..');
  const stateBadge = text(headingRow, new RegExp(`${badge}$`, 'i'));
  const returnBox = card.locator(':scope > div').first();
  await expect(stateBadge).toBeVisible();
  await expect(text(returnBox, new RegExp(`^${delay}$`, 'i'))).toBeVisible();
  if (checkColour) {
    await expect(stateBadge).toHaveCSS('background-color', colour);
    await expect(card).toHaveCSS('border-top-color', colour);
  }
}

async function finishHike(page, hike, choice) {
  const [list] = await Promise.all([responseFor(page, MY_API), link(page, 'My hikes').click()]);
  expect(await json(list)).toEqual(expect.arrayContaining([expect.objectContaining({ id: hike.id, status: 'IN_PROGRESS' })]));
  const card = page.getByRole('list', { name: 'Your hikes' }).getByRole('listitem', { name: `Hike to ${hike.destination}`, exact: true });
  await button(card, 'End hike').click();
  const dialog = dialogByTitle(page, 'End your hike?');
  const [response, refresh] = await Promise.all([
    responseFor(page, `${MY_API}/${hike.id}/finish`, 'POST'), responseFor(page, MY_API), button(dialog, choice).click(),
  ]);
  expect(await json(response)).toMatchObject({ id: hike.id, status: 'COMPLETED', finishedAt: expect.any(String) });
  expect(await json(refresh)).toEqual(expect.arrayContaining([expect.objectContaining({ id: hike.id, status: 'COMPLETED' })]));
  const [{ finished_at: saved }] = await sql('SELECT finished_at FROM hike WHERE id = $1', [hike.id]);
  expect(saved).toBeInstanceOf(Date);
  hike.finished = saved.getTime();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: choice === BACK_SAFELY
    ? `Welcome back! Your hike to ${hike.destination} is completed.` : `Your hike to ${hike.destination} is ended.` })).toBeVisible();
}

test('S1 — the real check alerts staff and emails the warden about the qualifying hike', async ({ page, browser, scenario: f, request }) => {
  test.setTimeout(CHECK_TIMEOUT + UI_TIMEOUT);
  const employee = await createUser(f, 'EMPLOYEE');
  const warden = await createUser(f, 'WARDEN');
  const wardenPage = await newPage(f, browser);
  await loginWithoutAlerts(page, employee);
  await loginWithoutAlerts(wardenPage, warden);

  const [a, b, c] = await seed(f, { label: 'A', delay: 125 }, { label: 'B', delay: 60 }, { label: 'C', delay: -120 });
  await waitForOverdue(request, f, warden, a, [2]);
  for (const staffPage of [page, wardenPage]) {
    expect(await checkAlerts(staffPage)).toEqual({
      returned: [],
      overdue: [expect.objectContaining({ hikeId: a.id, hoursLate: 2, isLast: false })],
    });
    await expectOverdue(staffPage, [[a, 2]]);
    await expect(staffPage).toHaveURL(`${BASE_URL}/slots`);
    await expect(heading(staffPage, 'Slots & tables')).toBeVisible();
  }
  for (const hike of [b, c]) {
    expect(await storedAlerts(hike)).toEqual([]);
    expect(await mailAbout(request, f, hike)).toEqual([]);
  }
});

test('S2 — an open staff page checks exactly at the next five-minute mark plus five seconds', async ({ page, scenario: f }) => {
  await pauseBrowserAt(page, f.now);
  const employee = await createUser(f, 'EMPLOYEE');
  await loginWithoutAlerts(page, employee);
  await expect(heading(page, 'Slots & tables')).toBeVisible();
  const requestTimes = () => page.evaluate(() => window.hikeAlertRequestTimes);
  const initial = await requestTimes();
  expect(new Set(initial)).toEqual(new Set([f.now]));

  const [hike] = await seed(f, { delay: 125, level: 2 });
  const boundary = f.now + POLL - ((f.now - POLL_OFFSET) % POLL);
  await page.clock.runFor(boundary - f.now - 1);
  expect(await requestTimes()).toEqual(initial);
  await expect(alertDialogs(page)).toHaveCount(0);

  expect(await readAlerts(page, () => page.clock.runFor(1))).toEqual({
    returned: [], overdue: [expect.objectContaining({ hikeId: hike.id, hoursLate: 2 })],
  });
  await expectOverdue(page, [[hike, 2]]);
  expect(await requestTimes()).toEqual([...initial, boundary]);
});

test('S3 — simultaneous overdue hikes show their current levels and update the open dialog', async ({ page, scenario: f, request }) => {
  test.setTimeout(CHECK_TIMEOUT + UI_TIMEOUT);
  const employee = await createUser(f, 'EMPLOYEE');
  const warden = await createUser(f, 'WARDEN');
  const [a, b, c] = await seed(f, { label: 'A', delay: 125 }, { label: 'B', delay: 245 }, { label: 'C', delay: 3 * 24 * 60 });
  const initial = [[a, 2], [b, 4], [c, 6]];
  await waitForCheck(request, f, initial.map(([hike, level]) => ({ hike, alert: overdue(level), subject: overdueSubject(hike, level) })));
  for (const [hike, level] of initial) await assertNotifications(request, f, warden, hike, [level]);

  await readAlerts(page, () => login(page, employee));
  const dialog = await expectOverdue(page, [[c, 6], [b, 4], [a, 2]]);
  const openDialog = await dialog.elementHandle();
  await openDialog.evaluate((node) => {
    window.hikeAlertClosed = false;
    new MutationObserver((changes) => {
      if (!node.open || changes.some(({ oldValue }) => oldValue === null)) window.hikeAlertClosed = true;
    }).observe(node, { attributes: true, attributeFilter: ['open'], attributeOldValue: true });
  });
  const [d] = await seed(f, { label: 'D', delay: 185, level: 3 });
  await checkAlerts(page);
  const updated = await expectOverdue(page, [[c, 6], [b, 4], [d, 3], [a, 2]]);
  expect(await updated.evaluate((node, previous) => node === previous, openDialog)).toBe(true);
  expect(await page.evaluate(() => window.hikeAlertClosed)).toBe(false);
});

for (const dismissal of ['Close', 'Escape']) {
  test(`S4 — ${dismissal} preserves the underlying dialog and dismisses the alert in this browser`, async ({ page, browser, scenario: f }) => {
    test.setTimeout(UI_TIMEOUT);
    const employee = await createUser(f, 'EMPLOYEE');
    const warden = await createUser(f, 'WARDEN');
    const wardenPage = await newPage(f, browser);
    await loginWithoutAlerts(wardenPage, warden);
    await loginWithoutAlerts(page, employee);
    await button(page, '+ New table set').click();
    const tableSet = dialogByTitle(page, 'New table set');
    const name = tableSet.getByRole('textbox', { name: 'Name', exact: true });
    const draft = `Draft ${f.token.slice(0, 8)}`;
    await name.fill(draft);
    const secondTab = await page.context().newPage();
    expect(await readAlerts(secondTab, () => secondTab.goto('/slots'))).toEqual(EMPTY_ALERTS);
    await page.bringToFront();

    const [hike] = await seed(f, { delay: 125, level: 2 });
    await checkAlerts(secondTab);
    await expectOverdue(secondTab, [[hike, 2]]);
    await checkAlerts(page);
    const dialog = await expectOverdue(page, [[hike, 2]]);
    if (dismissal === 'Escape') await page.keyboard.press('Escape');
    else await button(dialog, 'Close').click();

    await expect(alertDialogs(page)).toHaveCount(0);
    await expect(tableSet).toBeVisible();
    await expect(name).toHaveValue(draft);
    await expect(alertDialogs(secondTab)).toHaveCount(0);

    await button(tableSet, 'Cancel').click();
    const checkPersisted = async (action) => {
      const { overdue: alerts } = await readAlerts(page, action);
      expect(alerts.map(({ hikeId }) => hikeId)).toEqual([hike.id]);
      await renderAfterResponse(page);
      await expect(alertDialogs(page)).toHaveCount(0);
    };
    await checkPersisted(() => page.reload());
    await link(page, 'Reservations').click();
    await expect(heading(page, 'New reservation')).toBeVisible();
    await checkPersisted(() => becomeVisible(page));
    await logout(page);
    await checkPersisted(() => login(page, employee));

    await checkAlerts(wardenPage);
    await expectOverdue(wardenPage, [[hike, 2]]);
    const anotherBrowser = await newPage(f, browser);
    await readAlerts(anotherBrowser, () => login(anotherBrowser, employee));
    await closeAlert(anotherBrowser, await expectOverdue(anotherBrowser, [[hike, 2]]));
    const { overdue: alerts } = await readAlerts(anotherBrowser, () => anotherBrowser.reload());
    expect(alerts.map(({ hikeId }) => hikeId)).toEqual([hike.id]);
    await renderAfterResponse(anotherBrowser);
    await expect(alertDialogs(anotherBrowser)).toHaveCount(0);
  });
}

for (const [from, title] of [['Slots & tables', 'Slots & tables'], ['Reservations', 'New reservation'], ['The hut', HUT_HEADING]]) {
  test(`S5 — View active hikes opens the list from ${from}`, async ({ page, scenario: f }) => {
    const employee = await createUser(f, 'EMPLOYEE');
    await loginWithoutAlerts(page, employee);
    if (from !== 'Slots & tables') await link(page, from).click();
    await expect(heading(page, title)).toBeVisible();
    const [a] = await seed(f, { label: 'A', delay: 125, level: 2 });
    await checkAlerts(page);
    const dialog = await expectOverdue(page, [[a, 2]]);

    const active = await openActive(page, button(dialog, 'View active hikes'));
    expect(active).toEqual(expect.arrayContaining([expect.objectContaining({ id: a.id, state: 'OVERDUE' })]));
    await expect(alertDialogs(page)).toHaveCount(0);
    await expectState(page, a, 'OVERDUE', '2 h late');

    const [b] = await seed(f, { label: 'B', delay: 185, level: 3 });
    await checkAlerts(page);
    await closeAlert(page, await expectOverdue(page, [[b, 3]], { onActive: true }));
  });
}

for (const variant of ['hiker', 'visitor', 'after logout']) {
  test(`S6 — no alert requests or pop-up for the ${variant} variant`, async ({ page, scenario: f }) => {
    const [a] = await seed(f, { delay: 125, level: 2 });
    await pauseBrowserAt(page, f.now);
    // Keep the log across full navigations, including the second login after logout.
    const requests = [];
    page.on('request', (request) => { if (matchesRequest(request, ALERT_API)) requests.push(request); });
    let start = 0;
    if (variant === 'after logout') {
      const employee = await createUser(f, 'EMPLOYEE');
      await readAlerts(page, () => login(page, employee));
      await closeAlert(page, await expectOverdue(page, [[a, 2]]));
      expect(requests.length).toBeGreaterThan(0);
      page.on('response', (response) => {
        if (matchesRequest(response.request(), '/api/auth/logout', 'POST')) start = requests.length;
      });
      await logout(page);
      await expect(alertDialogs(page)).toHaveCount(0);
    }

    if (variant === 'visitor') {
      const [session] = await Promise.all([responseFor(page, '/api/auth/me'), page.goto('/')]);
      expect(session.status()).toBe(401);
      await expect(link(page, 'Log in')).toBeVisible();
    } else {
      await login(page, a.owner);
      if (variant === 'hiker') {
        const [response] = await Promise.all([responseFor(page, MY_API), link(page, 'My hikes').click()]);
        expect(await json(response)).toEqual(expect.arrayContaining([expect.objectContaining({ id: a.id })]));
        await expect(heading(page, 'My hikes')).toBeVisible();
        await expect(alertDialogs(page)).toHaveCount(0);
        await link(page, 'The hut').click();
      }
    }
    await expect(heading(page, variant === 'after logout' ? 'Book a table' : HUT_HEADING)).toBeVisible();
    await expect(alertDialogs(page)).toHaveCount(0);
    await becomeVisible(page);
    await page.clock.runFor(10 * MINUTE);
    expect(await page.evaluate(() => Date.now())).toBe(f.now + 10 * MINUTE);
    expect(await page.evaluate(() => window.hikeAlertRequestTimes)).toEqual([]);
    expect(requests.slice(start).map((request) => request.url())).toEqual([]);
    await expect(alertDialogs(page)).toHaveCount(0);
  });
}

test('S7 — levels 2, 3 and 6 reopen the alert and the last level is final', async ({ page, scenario: f, request }) => {
  test.setTimeout(4 * CHECK_TIMEOUT + UI_TIMEOUT);
  const employee = await createUser(f, 'EMPLOYEE');
  const warden = await createUser(f, 'WARDEN');
  await loginWithoutAlerts(page, employee);
  const [hike] = await seed(f, { delay: 125 });

  for (const [earlier, levels] of [[0, [2]], [HOUR, [2, 3]], [3 * HOUR, [2, 3, 6]]]) {
    if (earlier) await shiftHike(hike, earlier);
    await waitForOverdue(request, f, warden, hike, levels);
    await checkAlerts(page);
    await closeAlert(page, await expectOverdue(page, [[hike, levels.at(-1)]]));
  }

  await shiftHike(hike, 3 * HOUR);
  const [sentinel] = await seed(f, { label: 'Sentinel', delay: 125 });
  await waitForOverdue(request, f, warden, sentinel, [2]);
  await checkAlerts(page);
  await closeAlert(page, await expectOverdue(page, [[sentinel, 2]]));
  await assertNotifications(request, f, warden, hike, [2, 3, 6]);
  await openActive(page);
  await expectState(page, hike, 'OVERDUE', '6 h late');
});

async function observeAlertFetches(page) {
  await page.addInitScript((path) => {
    const fetch = window.fetch;
    const checks = window.hikeAlertFetches = [];
    window.fetch = (input, init) => {
      const response = fetch(input, init);
      const request = input instanceof Request ? input : null;
      const url = new URL(request?.url ?? input, location.origin);
      if (url.pathname === path && (init?.method ?? request?.method ?? 'GET') === 'GET') {
        const check = { signal: init?.signal ?? request?.signal, outcome: null };
        checks.push(check);
        void response.then(
          ({ status }) => { check.outcome = status; },
          () => { check.outcome = 'network failure'; },
        );
      }
      return response;
    };
    window.liveHikeAlertOutcomes = (start) => checks.slice(start)
      .filter(({ signal }) => !signal?.aborted).map(({ outcome }) => outcome);
  }, ALERT_API);
}

async function failAlertCheck(page, failure, trigger) {
  const start = await page.evaluate(() => window.hikeAlertFetches?.length ?? 0);
  const path = (url) => url.pathname === ALERT_API;
  const serverError = failure === 'server error';
  const body = { error: 'InternalServerError', message: 'Unexpected error' };
  const handle = (route) => {
    if (!matchesRequest(route.request(), ALERT_API)) return route.fallback();
    return serverError ? route.fulfill({ status: 500, json: body }) : route.abort('failed');
  };
  await page.route(path, handle);
  try {
    const terminalRequest = serverError
      ? page.waitForEvent('requestfinished', {
        predicate: async (request) => matchesRequest(request, ALERT_API) && (await request.response())?.status() === 500,
      })
      : page.waitForEvent('requestfailed', {
        predicate: (request) => matchesRequest(request, ALERT_API) && request.failure()?.errorText === 'net::ERR_FAILED',
      });
    const [request] = await Promise.all([terminalRequest, trigger()]);
    if (serverError) expect(await json(await request.response(), 500)).toEqual(body);

    // StrictMode can cancel a mount request even if interception has started. Keep the
    // route through settlement of the surviving fetch and the resulting render.
    await page.waitForFunction((start) => {
      const outcomes = window.liveHikeAlertOutcomes(start);
      return outcomes.length > 0 && outcomes.every((outcome) => outcome !== null);
    }, start);
    await renderAfterResponse(page);
    const outcomes = await page.evaluate((start) => window.liveHikeAlertOutcomes(start), start);
    expect(outcomes).toEqual([serverError ? 500 : 'network failure']);
  } finally {
    await page.unroute(path, handle);
  }
}

for (const failure of ['server error', 'network error']) {
  test(`S8 — polling recovers from a ${failure} and clears the alert after a 401`, async ({ page, scenario: f }) => {
    const employee = await createUser(f, 'EMPLOYEE');
    const [hike] = await seed(f, { delay: 125, level: 2 });
    await observeAlertFetches(page);
    await failAlertCheck(page, failure, () => login(page, employee));
    await expect(heading(page, 'Slots & tables')).toBeVisible();
    await expect(alertDialogs(page)).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);

    await checkAlerts(page);
    await expectOverdue(page, [[hike, 2]]);
    await failAlertCheck(page, failure, () => becomeVisible(page));
    await expectOverdue(page, [[hike, 2]]);
    await expect(page.getByRole('alert')).toHaveCount(0);

    await page.context().clearCookies();
    const [unauthorized] = await Promise.all([responseFor(page), becomeVisible(page)]);
    expect(await json(unauthorized, 401)).toMatchObject({ error: 'UnauthorizedError' });
    await expect(alertDialogs(page)).toHaveCount(0);
  });
}

for (const [label, choice] of [["I'm back safely", BACK_SAFELY], ["I didn't leave", DIDNT_LEAVE]]) {
  test(`S9 — ${label} after the overdue email alerts staff that the hiker returned`, async ({ page, browser, scenario: f, request }) => {
    test.setTimeout(3 * CHECK_TIMEOUT + UI_TIMEOUT);
    const warden = await createUser(f, 'WARDEN');
    const employee = await createUser(f, 'EMPLOYEE');
    const owner = await createUser(f);
    const hikerPage = await newPage(f, browser);
    await login(hikerPage, owner);
    await loginWithoutAlerts(page, employee);
    const [hike] = await seed(f, { owner, delay: 125 });
    await waitForOverdue(request, f, warden, hike, [2]);
    await checkAlerts(page);
    await expectOverdue(page, [[hike, 2]]);

    await finishHike(hikerPage, hike, choice);
    await waitForCheck(request, f, [{ hike, alert: returned, subject: returnedSubject(hike) }]);
    const snapshot = await checkAlerts(page);
    expect(snapshot.overdue).toEqual([]);
    expect(snapshot.returned).toEqual([expect.objectContaining({ hikeId: hike.id, finishedAt: local(hike.finished) })]);
    await closeAlert(page, await expectReturned(page, [hike]));
    expect((await openActive(page)).map(({ id }) => id)).not.toContain(hike.id);
    await expect(activeCard(page, hike)).toHaveCount(0);

    const anotherEmployee = await createUser(f, 'EMPLOYEE');
    const anotherPage = await newPage(f, browser);
    expect(await readAlerts(anotherPage, () => login(anotherPage, anotherEmployee))).toEqual(snapshot);
    await closeAlert(anotherPage, await expectReturned(anotherPage, [hike]));
    await assertNotifications(request, f, warden, hike, [2], true);

    await shiftHike(hike, HOUR);
    const [sentinel] = await seed(f, { label: 'Sentinel', delay: 125 });
    await waitForOverdue(request, f, warden, sentinel, [2]);
    for (const staffPage of [page, anotherPage]) {
      await checkAlerts(staffPage);
      await closeAlert(staffPage, await expectOverdue(staffPage, [[sentinel, 2]], { onActive: staffPage === page }));
    }
    await assertNotifications(request, f, warden, hike, [2], true);
  });
}

test('S10 — a hiker back before two hours triggers neither alert nor email', async ({ page, browser, scenario: f, request }) => {
  test.setTimeout(CHECK_TIMEOUT + UI_TIMEOUT);
  const warden = await createUser(f, 'WARDEN');
  const employee = await createUser(f, 'EMPLOYEE');
  const [hike] = await seed(f, { delay: 60 });
  const hikerPage = await newPage(f, browser);
  await login(hikerPage, hike.owner);
  await loginWithoutAlerts(page, employee);
  await finishHike(hikerPage, hike, BACK_SAFELY);

  const [sentinel] = await seed(f, { label: 'Sentinel', delay: 125 });
  await waitForOverdue(request, f, warden, sentinel, [2]);
  expect(await checkAlerts(page)).toEqual({
    returned: [], overdue: [expect.objectContaining({ hikeId: sentinel.id, hoursLate: 2 })],
  });
  await expectOverdue(page, [[sentinel, 2]]);
  expect(await storedAlerts(hike)).toEqual([]);
  expect(await mailAbout(request, f, hike)).toEqual([]);
});

test('S11 — returned alerts take priority and the alert dialogs never stack', async ({ page, scenario: f }) => {
  const employee = await createUser(f, 'EMPLOYEE');
  const [a, b, c, d] = await seed(f,
    { label: 'A', delay: 155, level: 2, returnedMinutesAgo: 20 },
    { label: 'B', delay: 245, level: 4 },
    { label: 'C', delay: 125, level: 2 },
    { label: 'D', delay: 155, level: 2, returnedMinutesAgo: 10 });
  await page.addInitScript(() => {
    window.maxOpenHikeAlerts = 0;
    new MutationObserver(() => {
      const dialogs = [...document.querySelectorAll('dialog[open]')].filter((dialog) => {
        const title = document.getElementById(dialog.getAttribute('aria-labelledby'))?.textContent;
        return /^(Overdue hikers?|Hiker returned)$/.test(title ?? '');
      });
      window.maxOpenHikeAlerts = Math.max(window.maxOpenHikeAlerts, dialogs.length);
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
  });
  await readAlerts(page, () => login(page, employee));
  const dialog = await expectReturned(page, [d, a]);
  await button(dialog, 'Close').click();
  await closeAlert(page, await expectOverdue(page, [[b, 4], [c, 2]]));
  expect(await page.evaluate(() => window.maxOpenHikeAlerts)).toBe(1);
});

test('S12 — Active hikes displays the states, colours and chronological order before and after Refresh', async ({ page, scenario: f }) => {
  await requireCleanActiveList();
  const employee = await createUser(f, 'EMPLOYEE');
  const [a, b, c, d] = await seed(f, { label: 'A', delay: 140, level: 2 }, { label: 'B', delay: 80 },
    { label: 'C', delay: 20 }, { label: 'D', delay: -120 });
  await readAlerts(page, () => login(page, employee));
  await closeAlert(page, await expectOverdue(page, [[a, 2]]));
  await openActive(page);
  await expectActiveOrder(page, [a, b, c, d]);
  await expect(alertDialogs(page)).toHaveCount(0);
  const unchanged = [[b, 'LATE', '1 h late'], [c, 'LATE', 'Late'], [d, 'ON_TIME', 'On time']];
  await expectState(page, a, 'OVERDUE', '2 h late', true);
  for (const [hike, state, delay] of unchanged) await expectState(page, hike, state, delay, true);
  const goodToKnow = page.getByRole('complementary', { name: 'Good to know', exact: true });
  for (const line of ['Green: on time. Yellow: late. Red: overdue, 2 hours or more late.',
    'A hike starts and ends at the hut. The destination is the point it reaches.',
    'The list refreshes every 5 minutes (:00, :05, :10…). Use Refresh to update it now.']) {
    await expect(text(goodToKnow, line)).toBeVisible();
  }

  await sql('UPDATE hike SET return_at = $2 WHERE id = $1', [a.id, new Date(a.back + 100 * MINUTE)]);
  const [response] = await Promise.all([responseFor(page, ACTIVE_API), button(page, 'Refresh').click()]);
  expect((await json(response)).map(({ id }) => id)).toEqual([b.id, a.id, c.id, d.id]);
  await expectActiveOrder(page, [b, a, c, d]);
  await expectState(page, a, 'LATE', 'Late', true);
  for (const [hike, state, delay] of unchanged) await expectState(page, hike, state, delay, true);
});

async function expectCentered(dialog) {
  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  expect(box.x).toBeGreaterThan(0);
  expect(box.x + box.width).toBeLessThan(PHONE.width);
  expect(box.y).toBeGreaterThan(0);
  expect(box.y + box.height).toBeLessThan(PHONE.height);
  expect(Math.abs(box.x - (PHONE.width - box.x - box.width))).toBeLessThan(PHONE.width * 0.05);
  expect(Math.abs(box.y - (PHONE.height - box.y - box.height))).toBeLessThan(PHONE.height * 0.1);
  expect(await dialog.evaluate((node) => [node, ...node.querySelectorAll('form, div, ul, li')]
    .every((element) => element.scrollWidth <= element.clientWidth + 1))).toBe(true);
  for (const control of await dialog.getByRole('button').all()) await expect(control).toBeInViewport({ ratio: 1 });
}

async function expectWrapped(locator) {
  expect(await locator.evaluate((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size;
  })).toBeGreaterThan(1);
}

const expectNoHorizontalScroll = async (page) => expect(await page.evaluate(() =>
  document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

test('S13 — phone alerts are centred and readable and the active cards fit the viewport', async ({ page, scenario: f }) => {
  await page.setViewportSize(PHONE);
  await requireCleanActiveList();
  const employee = await createUser(f, 'EMPLOYEE');
  const [a, b, c, d] = await seed(f, { label: 'A', delay: 185, level: 3, long: true }, { label: 'B', delay: 125, level: 2 },
    { label: 'C', delay: 20 }, { label: 'D', delay: -120 });
  await readAlerts(page, () => login(page, employee));
  const dialog = await expectOverdue(page, [[a, 3], [b, 2]]);
  await expectCentered(dialog);
  const longRow = dialog.getByRole('listitem').filter({ hasText: hikerName(a) });
  await expectWrapped(text(longRow, hikerName(a)));
  await expectWrapped(text(longRow, `${a.destination} · back by ${timeOf(a.back)}`));
  for (const row of await dialog.getByRole('listitem').all()) await expect(row).toBeInViewport({ ratio: 1 });
  await expectNoHorizontalScroll(page);

  await openActive(page, button(dialog, 'View active hikes'));
  await expect(alertDialogs(page)).toHaveCount(0);
  await expectActiveOrder(page, [a, b, c, d]);
  for (const [hike, state, delay] of [[a, 'OVERDUE', '3 h late'], [b, 'OVERDUE', '2 h late'],
    [c, 'LATE', 'Late'], [d, 'ON_TIME', 'On time']]) await expectState(page, hike, state, delay);
  await expectWrapped(heading(activeCard(page, a), hikerName(a)));
  await expectWrapped(text(activeCard(page, a).getByRole('paragraph'), a.destination));
  await expectNoHorizontalScroll(page);

  const [e] = await seed(f, { label: 'E', delay: 155, returnedMinutesAgo: 10 });
  await checkAlerts(page);
  const safe = await expectReturned(page, [e]);
  await expectCentered(safe);
  await expect(safe.getByRole('listitem')).toBeInViewport({ ratio: 1 });
  await expectNoHorizontalScroll(page);
});
