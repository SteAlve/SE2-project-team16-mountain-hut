// MH-22 acceptance coverage from docs/e2e-definitions/MH-22-confirm-safe-arrival-e2e-scenarios.md.
// Real browser, API and PostgreSQL. Mailpit is read when MAILPIT_URL is set.
// Controlled responses are used only where the scenario says so: S8 holds the real request and
// S9, S15 make one request fail. Everything else uses the real backend.
// The launcher runs the backend on the real host clock, so these tests cannot pin server time.
// Hikes that have started, finished or are late are seeded directly, because registration refuses a
// departure in the past. The boundary at the departure instant is left to the backend tests.
// The MH-24 job runs every minute in the E2E server: every in-progress fixture has its expected
// return in the future or less than two hours in the past, so no alert and no email is raised.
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
const PASSWORD = 'quota-e2e-mh22';
const BASE_URL = 'http://localhost:5173';
const PHONE = { width: 390, height: 844 };
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const GENERIC_END = 'Your hike is not ended yet: something went wrong on our side, try again.';
const GENERIC_CANCEL = 'Your hike is not cancelled yet: something went wrong on our side, try again.';
const FOOTER_END = 'Back, or never left? End the hike.';
const FOOTER_CANCEL = 'Not leaving? Cancel the hike.';

let pool;
let passwordHash;
const sql = async (query, params = []) => (await pool.query(query, params)).rows;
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
    expect(smtpHost, 'Set MAILPIT_URL when SMTP is configured so fixture mail can be checked and cleaned up').toBeFalsy();
  }
  return { url, name };
}

const at = (day, time) => clock.at(day, time, ZONE).getTime();
const local = (time) => clock.localDateTime(time, ZONE);
const minuteOf = (time) => Math.floor(time / MINUTE) * MINUTE;
const ceilToFive = (time) => Math.ceil(time / (5 * MINUTE)) * 5 * MINUTE;

function dayText(date) {
  const day = new Date(`${date}T12:00:00Z`);
  return `${WEEKDAYS[day.getUTCDay()]} ${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]}`;
}
// 'Sat 17 Jul · 15:12', as formatMoment of the client writes a 'YYYY-MM-DDTHH:MM' moment.
const momentText = (localMoment) => `${dayText(localMoment.slice(0, 10))} · ${localMoment.slice(11, 16)}`;

async function deleteMailTo(request, email) {
  const found = await request.get(`${MAILPIT}/api/v1/search`, { params: { query: `to:"${email}"`, limit: 100 } });
  expect(found.ok(), await found.text()).toBe(true);
  const { messages } = await found.json();
  const ids = [...new Set((messages ?? []).map(({ ID }) => ID))];
  if (!ids.length) return;
  expect(ids.every((id) => typeof id === 'string' && /^[A-Za-z0-9_-]+$/.test(id)), 'Mailpit returned an invalid ID').toBe(true);
  const removed = await request.delete(`${MAILPIT}/api/v1/messages`, { data: { IDs: ids } });
  expect(removed.ok(), await removed.text()).toBe(true);
}

async function mailSearch(request, query) {
  const found = await request.get(`${MAILPIT}/api/v1/search`, { params: { query, limit: 100 } });
  expect(found.ok(), await found.text()).toBe(true);
  const { messages } = await found.json();
  return messages ?? [];
}
const mailTo = (request, email) => mailSearch(request, `to:"${email}"`);

async function deleteFixtures(f) {
  if (!f.users.length) return;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const [{ alerts }] = (await client.query("SELECT to_regclass('hike_alert') IS NOT NULL AS alerts")).rows;
    if (alerts) {
      await client.query('DELETE FROM hike_alert WHERE hike_id IN (SELECT id FROM hike WHERE hiker_id = ANY($1::integer[]))', [f.users]);
    }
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

const test = base.extend({
  scenario: async ({ request }, use) => {
    const f = { token: randomUUID(), sequence: 0, users: [], emails: [] };
    try {
      await use(f);
    } finally {
      try {
        await deleteFixtures(f);
      } finally {
        if (MAILPIT) for (const email of f.emails) await deleteMailTo(request, email);
      }
    }
  },
});

test.use({ timezoneId: ZONE });
test.beforeAll(async ({ request }) => {
  const { url, name } = await validateEnvironment(request);
  const { Pool } = requireServer('pg');
  pool = new Pool({ connectionString: url });
  const [connected] = await sql('SELECT current_database() AS name');
  expect(connected.name).toBe(name);
  await sql('SELECT id, start_point, passage_points, finished_at FROM hike LIMIT 0');
  const { hash } = await import('../../server/src/passwordHasher.js');
  passwordHash = await hash(PASSWORD);
});
test.afterAll(async () => { if (pool) await pool.end(); });

async function createUser(f, role = 'HIKER') {
  const firstName = `E2E ${++f.sequence}`;
  const lastName = `MH22 ${f.token.slice(0, 8)}`;
  const email = `mh22-${f.token}-${f.sequence}@example.com`;
  const [{ id }] = await sql(`INSERT INTO app_user (first_name, last_name, email, role, password_hash)
    VALUES ($1, $2, $3, $4, $5) RETURNING id`, [firstName, lastName, email, role, passwordHash]);
  f.users.push(id);
  f.emails.push(email);
  return { id, firstName, lastName, email, role };
}

// A hike of the fixture: `departure`, `back` and `finished` are instants (milliseconds).
// The default is a hike in progress, not overdue: it left an hour ago and is back in an hour.
async function seed(f, owner, { departure, back, finished = null, label = 'Summit', route, passagePoints = [], start = null } = {}) {
  const now = Date.now();
  const leaves = departure ?? now - HOUR;
  const returns = back ?? leaves + 2 * HOUR;
  const marker = `${++f.sequence} ${f.token}`;
  const hike = {
    start, destination: `${label} ${marker}`, route: route ?? `Ridge path ${marker}`, passagePoints,
    departureAt: local(leaves), returnAt: local(returns),
  };
  const [{ id }] = await sql(`INSERT INTO hike (hiker_id, start_point, destination, route, passage_points, departure_at, return_at, finished_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`, [owner.id, hike.start, hike.destination, hike.route,
    hike.passagePoints, new Date(leaves), new Date(returns), finished === null ? null : new Date(finished)]);
  return { id, owner, ...hike, departure: leaves, back: returns, finished };
}

const row = async (id) => (await sql(`SELECT id, finished_at, departure_at, return_at,
  finished_at IS NOT NULL AND finished_at = date_trunc('minute', finished_at) AS aligned FROM hike WHERE id = $1`, [id]))[0];
const stored = (f) => sql('SELECT * FROM hike WHERE hiker_id = ANY($1::integer[]) ORDER BY id', [f.users]);

// The hike was finished by the request: the stored moment is a whole minute (seconds and
// milliseconds are zero), within the minutes of the request. Returns the moment.
async function assertFinishedStored(id, { before, after }) {
  const saved = await row(id);
  expect(saved.finished_at, 'finished_at must be saved').not.toBeNull();
  expect(saved.aligned, 'finished_at has seconds and milliseconds equal to zero').toBe(true);
  const moment = saved.finished_at.getTime();
  expect(moment % MINUTE).toBe(0);
  expect(moment).toBeGreaterThanOrEqual(minuteOf(before));
  expect(moment).toBeLessThanOrEqual(minuteOf(after));
  return moment;
}
const assertNotFinished = async (...ids) => {
  for (const id of ids) expect((await row(id))?.finished_at ?? null).toBeNull();
};

// ---------- locators ----------
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const heading = (scope, name) => scope.getByRole('heading', { name, exact: true });
const tablist = (page) => page.getByRole('tablist', { name: 'Your hikes', exact: true });
const tabs = (page) => tablist(page).getByRole('tab');
const tab = (page, name, count) => tablist(page).getByRole('tab', { name: `${name} ${count}`, exact: true });
const myList = (page) => page.getByRole('list', { name: 'Your hikes', exact: true });
const hikeCard = (page, h) => myList(page).getByRole('listitem', { name: `Hike to ${h.destination}`, exact: true });
const footer = (card) => card.locator('footer');
const note = (page, text) => page.getByRole('status').filter({ hasText: text });
const dialogByTitle = (page, title) => page.getByRole('dialog', { name: title, exact: true });
const endDialog = (page) => dialogByTitle(page, 'End your hike?');
const cancelDialog = (page) => dialogByTitle(page, 'Cancel this hike?');
const backChoice = (d) => d.getByRole('button', { name: /^I’m back safely/ });
const leftChoice = (d) => d.getByRole('button', { name: /^I didn’t leave/ });
const savingChoice = (d) => d.getByRole('button', { name: /^Saving…/ });
const confirmCancel = (d) => button(d, 'Cancel hike');
const status = (card, label) => card.getByText(new RegExp(`^${label}$`, 'i'));

const isFinishRequest = (request) => request.method() === 'POST' && /^\/api\/hikes\/\d+\/finish$/.test(new URL(request.url()).pathname);
const finishResponse = (page, id) => page.waitForResponse((response) => response.request().method() === 'POST'
  && new URL(response.url()).pathname === `/api/hikes/${id}/finish`);
const listResponse = (page) => page.waitForResponse((response) => response.request().method() === 'GET'
  && new URL(response.url()).pathname === '/api/hikes');
const responseFor = (page, path, method = 'GET') => page.waitForResponse((response) => response.request().method() === method
  && new URL(response.url()).pathname === path);
const observeFinish = (page) => {
  const seen = [];
  page.on('request', (request) => { if (isFinishRequest(request)) seen.push(request.url()); });
  return seen;
};

async function json(response, status = 200) {
  expect(response.status(), await response.text()).toBe(status);
  return response.json();
}

async function login(page, user) {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  const [response] = await Promise.all([responseFor(page, '/api/auth/login', 'POST'), button(page, 'Log in').click()]);
  expect(await json(response)).toMatchObject({ id: user.id, role: user.role });
  await expect(page).toHaveURL(user.role === 'HIKER' ? /\/book$/ : /\/slots$/);
}

// Opens My hikes through the navigation (a menu on a phone) and returns the list the server sent.
async function openMyHikes(page) {
  const menu = button(page, 'Open menu');
  const link = page.getByRole('link', { name: 'My hikes', exact: true });
  await expect(menu.or(link)).toBeVisible();
  if (await menu.isVisible()) await menu.click();
  await expect(link).toBeVisible();
  const [response] = await Promise.all([listResponse(page), link.click()]);
  const list = await json(response);
  await expect(heading(page, 'My hikes')).toBeVisible();
  return list;
}
async function loadMyHikes(page, via = 'goto') {
  const [response] = await Promise.all([listResponse(page), via === 'reload' ? page.reload() : page.goto('/hikes')]);
  const list = await json(response);
  await expect(heading(page, 'My hikes')).toBeVisible();
  await expect(page.getByText('Loading your hikes…')).toHaveCount(0);
  return list;
}

async function expectTabs(page, { inProgress, planned, finished }) {
  await expect(tabs(page)).toHaveCount(3);
  await expect(tab(page, 'In progress', inProgress)).toBeVisible();
  await expect(tab(page, 'Planned', planned)).toBeVisible();
  await expect(tab(page, 'Finished', finished)).toBeVisible();
}
const selectedTab = async (page, name, count) => expect(tab(page, name, count)).toHaveAttribute('aria-selected', 'true');
const cardNames = (page) => myList(page).locator(':scope > li');
async function expectCards(page, hikes) {
  await expect(cardNames(page)).toHaveCount(hikes.length);
  for (const [i, h] of hikes.entries()) await expect(cardNames(page).nth(i)).toHaveAttribute('aria-label', `Hike to ${h.destination}`);
}
async function expectInProgress(page, h) {
  const card = hikeCard(page, h);
  await expect(card).toBeVisible();
  await expect(status(card, 'In progress')).toBeVisible();
  await expect(footer(card)).toContainText(FOOTER_END);
  await expect(button(footer(card), 'End hike')).toBeVisible();
  await expect(button(card, 'Cancel hike')).toHaveCount(0);
}
async function expectPlanned(page, h) {
  const card = hikeCard(page, h);
  await expect(card).toBeVisible();
  await expect(status(card, 'Planned')).toBeVisible();
  await expect(footer(card)).toContainText(FOOTER_CANCEL);
  await expect(button(footer(card), 'Cancel hike')).toBeVisible();
  await expect(button(card, 'End hike')).toHaveCount(0);
}
async function expectCompleted(page, h, finishedMoment) {
  const card = hikeCard(page, h);
  await expect(card).toBeVisible();
  await expect(status(card, 'Completed')).toBeVisible();
  await expect(footer(card)).toHaveText(`Completed on ${momentText(finishedMoment)}.`);
  await expect(card.getByRole('button', { name: /^(End|Cancel) hike$/ })).toHaveCount(0);
  await expect(heading(card, h.destination)).not.toHaveCSS('text-decoration-line', 'line-through');
}
async function expectCancelled(page, h, finishedMoment) {
  const card = hikeCard(page, h);
  await expect(card).toBeVisible();
  await expect(status(card, 'Cancelled')).toBeVisible();
  await expect(footer(card)).toHaveText(`Cancelled on ${momentText(finishedMoment)}.`);
  await expect(card.getByRole('button', { name: /^(End|Cancel) hike$/ })).toHaveCount(0);
  await expect(heading(card, h.destination)).toHaveCSS('text-decoration-line', 'line-through');
}
// The moment the server saved, as the API writes it (hut time).
const apiFinished = (body) => body.finishedAt;

// Presses End hike or Cancel hike on a card and a choice of the dialog. Returns the real answer.
async function finishThroughUi(page, h, kind) {
  const card = hikeCard(page, h);
  if (kind === 'cancel') {
    await button(card, 'Cancel hike').click();
    await expect(cancelDialog(page)).toBeVisible();
  } else {
    await button(card, 'End hike').click();
    await expect(endDialog(page)).toBeVisible();
  }
  const answer = finishResponse(page, h.id);
  const refreshed = listResponse(page);
  refreshed.catch(() => {});
  const before = Date.now();
  if (kind === 'cancel') await confirmCancel(cancelDialog(page)).click();
  else if (kind === 'left') await leftChoice(endDialog(page)).click();
  else await backChoice(endDialog(page)).click();
  const response = await answer;
  const after = Date.now();
  const body = await json(response);
  await refreshed.catch(() => {});
  await expect(page.getByRole('dialog')).toHaveCount(0);
  return { body, before, after };
}

async function otherContext(browser, viewport) {
  return browser.newContext({ baseURL: BASE_URL, timezoneId: ZONE, viewport });
}

// Finishing a hike sends no email. The hiker's own inbox must stay empty. The warden is not a fixture of the
// hiker's mail: the MH-24 job may deliver an alert of another test to any warden, so only mail that mentions this
// test's token (the destinations of its hikes carry it) counts. Only mail sent by now is covered, not mail
// queued for a later tick of the MH-24 job.
async function expectNoMail(f, request, hiker, warden) {
  if (!MAILPIT) return;
  expect(await mailTo(request, hiker.email), `No email to ${hiker.email}`).toEqual([]);
  expect(await mailSearch(request, `to:"${warden.email}" "${f.token}"`), `No email about this hike to ${warden.email}`).toEqual([]);
}

// A hiker with the standard mix of hikes (S1). The hikes in progress do not overlap: A is late but
// not overdue (back 90 minutes ago, still not finished), B left an hour ago.
async function seedMix(f, owner, { inProgress = true } = {}) {
  const now = Date.now();
  const mix = {};
  if (inProgress) {
    mix.a = await seed(f, owner, { label: 'Ridge A', departure: now - 6 * HOUR, back: now - 90 * MINUTE });
    mix.b = await seed(f, owner, { label: 'Ridge B', departure: now - HOUR, back: now + 3 * HOUR });
  }
  mix.p1 = await seed(f, owner, { label: 'Planned one', departure: now + DAY, back: now + DAY + 4 * HOUR });
  mix.p2 = await seed(f, owner, { label: 'Planned two', departure: now + 2 * DAY, back: now + 2 * DAY + 4 * HOUR });
  mix.done = await seed(f, owner, {
    label: 'Done', departure: now - 2 * DAY, back: now - 2 * DAY + 4 * HOUR, finished: minuteOf(now - 2 * DAY + 3 * HOUR),
  });
  mix.cancelled = await seed(f, owner, {
    label: 'Cancelled', departure: now - 5 * DAY, back: now - 5 * DAY + 4 * HOUR, finished: minuteOf(now - 6 * DAY),
  });
  return mix;
}

for (const layout of ['desktop', 'phone']) {
  test.describe(layout, () => {
    const phone = layout === 'phone';
    if (phone) test.use({ viewport: PHONE });

    for (const variant of ['with hikes in progress', 'without a hike in progress']) {
      test(`S1 — groups the hikes in tabs with their buttons (${variant})`, async ({ page, scenario: f }) => {
        const owner = await createUser(f);
        const withProgress = variant === 'with hikes in progress';
        const m = await seedMix(f, owner, { inProgress: withProgress });
        const before = await stored(f);

        await login(page, owner);
        const list = await openMyHikes(page);
        const all = [m.cancelled, m.done, m.a, m.b, m.p1, m.p2].filter(Boolean).sort((x, y) => x.departure - y.departure);
        expect(list.map(({ id }) => id)).toEqual(all.map(({ id }) => id));

        await expectTabs(page, { inProgress: withProgress ? 2 : 0, planned: 2, finished: 2 });
        if (withProgress) {
          await selectedTab(page, 'In progress', 2);
          await expectCards(page, [m.a, m.b]);
          await expectInProgress(page, m.a);
          await expectInProgress(page, m.b);
        } else {
          await selectedTab(page, 'Planned', 2);
          await tab(page, 'In progress', 0).click();
          await expect(heading(page, 'No hike in progress.')).toBeVisible();
          await expect(myList(page)).toHaveCount(0);
          await tab(page, 'Planned', 2).click();
        }

        await tab(page, 'Planned', 2).click();
        await expectCards(page, [m.p1, m.p2]);
        await expectPlanned(page, m.p1);
        await expectPlanned(page, m.p2);

        await tab(page, 'Finished', 2).click();
        await expectCards(page, [m.done, m.cancelled]);
        await expectCompleted(page, m.done, local(m.done.finished));
        await expectCancelled(page, m.cancelled, local(m.cancelled.finished));

        if (phone) {
          // Tabs share the width of the screen, equally.
          const bar = await tablist(page).boundingBox();
          expect(bar.width).toBeLessThanOrEqual(PHONE.width);
          const boxes = [];
          for (let i = 0; i < 3; i += 1) boxes.push(await tabs(page).nth(i).boundingBox());
          expect(Math.abs(boxes[0].width - boxes[1].width)).toBeLessThanOrEqual(2);
          expect(Math.abs(boxes[1].width - boxes[2].width)).toBeLessThanOrEqual(2);
          expect(Math.abs(boxes.reduce((sum, box) => sum + box.width, 0) - bar.width)).toBeLessThanOrEqual(4);
          // The status is above the destination and the button fills the footer.
          await tab(page, 'Planned', 2).click();
          const card = hikeCard(page, m.p1);
          const statusBox = await status(card, 'Planned').boundingBox();
          const destinationBox = await heading(card, m.p1.destination).boundingBox();
          expect(statusBox.y + statusBox.height).toBeLessThanOrEqual(destinationBox.y + 1);
          const footerBox = await footer(card).boundingBox();
          const buttonBox = await button(footer(card), 'Cancel hike').boundingBox();
          expect(Math.abs(buttonBox.width - footerBox.width)).toBeLessThanOrEqual(1);
          expect(Math.abs(buttonBox.x - footerBox.x)).toBeLessThanOrEqual(1);
          if (withProgress) {
            await tab(page, 'In progress', 2).click();
            const progressCard = hikeCard(page, m.a);
            const endBox = await button(footer(progressCard), 'End hike').boundingBox();
            const progressFooter = await footer(progressCard).boundingBox();
            expect(Math.abs(endBox.width - progressFooter.width)).toBeLessThanOrEqual(1);
          }
        }
        expect(await stored(f)).toEqual(before);
      });
    }

    test('S2 — "I’m back safely" completes the hike in progress', async ({ page, browser, request, scenario: f }) => {
      const owner = await createUser(f);
      const other = await createUser(f);
      const warden = await createUser(f, 'WARDEN');
      const mine = await seed(f, owner, { label: 'Passo Alpe Lunga' });
      const theirs = await seed(f, other, { label: 'Cima Rossa' });
      const seen = observeFinish(page);

      await login(page, owner);
      await loadMyHikes(page);
      await expectTabs(page, { inProgress: 1, planned: 0, finished: 0 });
      await expectInProgress(page, mine);

      await button(hikeCard(page, mine), 'End hike').click();
      const dialog = endDialog(page);
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(`Tell the hut how your hike to ${mine.destination} went. This cannot be undone.`);
      await expect(backChoice(dialog)).toContainText('I went and I am back.');
      await expect(leftChoice(dialog)).toContainText('I never set off.');
      await expect(button(dialog, 'Not now')).toBeVisible();

      const answer = finishResponse(page, mine.id);
      const refreshed = listResponse(page);
      refreshed.catch(() => {});
      const before = Date.now();
      await backChoice(dialog).click();
      const response = await answer;
      const after = Date.now();
      const body = await json(response);
      await refreshed;
      expect(seen).toHaveLength(1);
      expect(body).toMatchObject({ id: mine.id, status: 'COMPLETED', destination: mine.destination });
      expect(body.finishedAt).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/);

      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(note(page, `Welcome back! Your hike to ${mine.destination} is completed.`)).toBeVisible();
      await selectedTab(page, 'Finished', 1);
      const moment = await assertFinishedStored(mine.id, { before, after });
      expect(apiFinished(body)).toBe(local(moment));
      await expectCompleted(page, mine, local(moment));
      await expectTabs(page, { inProgress: 0, planned: 0, finished: 1 });
      await tab(page, 'In progress', 0).click();
      await expect(heading(page, 'No hike in progress.')).toBeVisible();

      // The note goes away with a reload; the finished hike and its time stay.
      const reloaded = await loadMyHikes(page, 'reload');
      expect(reloaded.find(({ id }) => id === mine.id)).toMatchObject({ status: 'COMPLETED', finishedAt: local(moment) });
      await expect(note(page, 'Welcome back!')).toHaveCount(0);
      await selectedTab(page, 'Planned', 0);
      await tab(page, 'Finished', 1).click();
      await expectCompleted(page, mine, local(moment));
      const saved = await row(mine.id);
      expect(saved.finished_at.getTime()).toBe(moment);

      // Another hiker is not affected and sees nothing of this hike.
      const context = await otherContext(browser, page.viewportSize());
      try {
        const second = await context.newPage();
        await login(second, other);
        await loadMyHikes(second);
        await expectTabs(second, { inProgress: 1, planned: 0, finished: 0 });
        await expectInProgress(second, theirs);
        await expect(second.getByText(mine.destination)).toHaveCount(0);
      } finally {
        await context.close();
      }
      await assertNotFinished(theirs.id);
      await expectNoMail(f, request, owner, warden);
    });

    test('S4 — a planned hike can be cancelled', async ({ page, request, scenario: f }) => {
      const owner = await createUser(f);
      const warden = await createUser(f, 'WARDEN');
      const now = Date.now();
      const first = await seed(f, owner, { label: 'Cima Rossa', departure: now + DAY, back: now + DAY + 4 * HOUR });
      const second = await seed(f, owner, { label: 'Lago Chiaretto', departure: now + 2 * DAY, back: now + 2 * DAY + 4 * HOUR });
      const seen = observeFinish(page);

      await login(page, owner);
      await loadMyHikes(page);
      await selectedTab(page, 'Planned', 2);
      await expectPlanned(page, first);
      await button(hikeCard(page, first), 'Cancel hike').click();
      const dialog = cancelDialog(page);
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(`Your hike to ${first.destination} (${momentText(first.departureAt)}) will be cancelled. This cannot be undone.`);
      await expect(button(dialog, 'Keep the hike')).toBeVisible();

      const answer = finishResponse(page, first.id);
      const refreshed = listResponse(page);
      refreshed.catch(() => {});
      const before = Date.now();
      await confirmCancel(dialog).click();
      const response = await answer;
      const after = Date.now();
      const body = await json(response);
      await refreshed;
      expect(seen).toHaveLength(1);
      expect(body).toMatchObject({ id: first.id, status: 'CANCELLED' });

      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(note(page, `Your hike to ${first.destination} is cancelled.`)).toBeVisible();
      await selectedTab(page, 'Finished', 1);
      const moment = await assertFinishedStored(first.id, { before, after });
      expect(moment).toBeLessThan(first.departure);
      await expectCancelled(page, first, local(moment));
      await expectTabs(page, { inProgress: 0, planned: 1, finished: 1 });
      await tab(page, 'Planned', 1).click();
      await expectCards(page, [second]);
      await expectPlanned(page, second);
      await assertNotFinished(second.id);

      await loadMyHikes(page, 'reload');
      await expect(note(page, 'is cancelled.')).toHaveCount(0);
      await tab(page, 'Finished', 1).click();
      await expectCancelled(page, first, local(moment));
      await expectNoMail(f, request, owner, warden);
    });
  });
}

test('S3 — "I didn’t leave" finishes the hike as completed', async ({ page, scenario: f }) => {
  const owner = await createUser(f);
  const mine = await seed(f, owner, { label: 'Passo Alpe Lunga' });
  const seen = observeFinish(page);

  await login(page, owner);
  await loadMyHikes(page);
  const { body, before, after } = await finishThroughUi(page, mine, 'left');
  expect(seen).toHaveLength(1);
  expect(body).toMatchObject({ id: mine.id, status: 'COMPLETED' });
  await expect(note(page, `Your hike to ${mine.destination} is ended.`)).toBeVisible();
  await selectedTab(page, 'Finished', 1);
  const moment = await assertFinishedStored(mine.id, { before, after });
  expect(body.finishedAt).toBe(local(moment));
  // Its departure had passed (PO #53): the hike is completed, not cancelled.
  await expectCompleted(page, mine, local(moment));
  await expect(status(hikeCard(page, mine), 'Cancelled')).toHaveCount(0);
});

for (const kind of ['end', 'cancel']) {
  test(`S5 — closing the ${kind === 'end' ? 'End hike' : 'Cancel hike'} dialog changes nothing`, async ({ page, scenario: f }) => {
    const owner = await createUser(f);
    const now = Date.now();
    const running = await seed(f, owner, { label: 'Running' });
    const planned = await seed(f, owner, { label: 'Planned', departure: now + DAY, back: now + DAY + 4 * HOUR });
    const seen = observeFinish(page);

    await login(page, owner);
    await loadMyHikes(page);
    const target = kind === 'end' ? running : planned;
    const dialogOf = kind === 'end' ? endDialog : cancelDialog;
    if (kind === 'cancel') await tab(page, 'Planned', 1).click();
    const open = () => button(hikeCard(page, target), kind === 'end' ? 'End hike' : 'Cancel hike').click();

    await open();
    await expect(dialogOf(page)).toBeVisible();
    await button(dialogOf(page), kind === 'end' ? 'Not now' : 'Keep the hike').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await open();
    await expect(dialogOf(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    expect(seen).toEqual([]);
    await expect(page.getByRole('status')).toHaveCount(0);
    await expectTabs(page, { inProgress: 1, planned: 1, finished: 0 });
    await loadMyHikes(page, 'reload');
    await expectTabs(page, { inProgress: 1, planned: 1, finished: 0 });
    await expectInProgress(page, running);
    await tab(page, 'Planned', 1).click();
    await expectPlanned(page, planned);
    await assertNotFinished(running.id, planned.id);
  });
}

test('S6 — a cancellation confirmed after the departure is recorded as completed', async ({ page, scenario: f }) => {
  // The fixture hiker has only this hike, so moving its departure cannot overlap another one.
  const owner = await createUser(f);
  const now = Date.now();
  const planned = await seed(f, owner, { label: 'Cima Rossa', departure: now + DAY, back: now + DAY + 4 * HOUR });

  await login(page, owner);
  await loadMyHikes(page);
  await expectPlanned(page, planned);
  await button(hikeCard(page, planned), 'Cancel hike').click();
  await expect(cancelDialog(page)).toBeVisible();
  // The departure passes meanwhile; the browser still shows the hike as planned.
  await sql('UPDATE hike SET departure_at = $2 WHERE id = $1', [planned.id, new Date(now - HOUR)]);
  await expectPlanned(page, planned);

  const answer = finishResponse(page, planned.id);
  const before = Date.now();
  await confirmCancel(cancelDialog(page)).click();
  const response = await answer;
  const after = Date.now();
  expect(await json(response)).toMatchObject({ id: planned.id, status: 'COMPLETED' });
  await expect(note(page, `Your hike to ${planned.destination} had already started, so it is completed, not cancelled.`)).toBeVisible();
  const moment = await assertFinishedStored(planned.id, { before, after });
  await selectedTab(page, 'Finished', 1);
  await expectCompleted(page, { ...planned }, local(moment));
  await expect(status(hikeCard(page, planned), 'Cancelled')).toHaveCount(0);
});

test('S7 — a late hike can still be ended', async ({ page, scenario: f }) => {
  const owner = await createUser(f);
  const now = Date.now();
  // Back an hour ago: late, but less than two hours, so MH-24 raises nothing.
  const late = await seed(f, owner, { label: 'Late', departure: now - 5 * HOUR, back: now - HOUR });

  await login(page, owner);
  await loadMyHikes(page);
  await selectedTab(page, 'In progress', 1);
  await expectInProgress(page, late);
  const { body, before, after } = await finishThroughUi(page, late, 'back');
  expect(body.status).toBe('COMPLETED');
  const moment = await assertFinishedStored(late.id, { before, after });
  // Completed at the time of the click, not at the expected return.
  expect(moment).toBeGreaterThan(late.back);
  await selectedTab(page, 'Finished', 1);
  await expectCompleted(page, late, local(moment));
  await expect(footer(hikeCard(page, late))).not.toContainText(momentText(late.returnAt));
});

for (const kind of ['end', 'cancel']) {
  test(`S8 — while the ${kind === 'end' ? 'End hike' : 'Cancel hike'} request is pending the controls are disabled and one request is sent`, async ({ page, scenario: f }) => {
    const owner = await createUser(f);
    const now = Date.now();
    const target = kind === 'end'
      ? await seed(f, owner, { label: 'Running' })
      : await seed(f, owner, { label: 'Planned', departure: now + DAY, back: now + DAY + 4 * HOUR });
    const seen = observeFinish(page);

    await login(page, owner);
    await loadMyHikes(page);
    const dialogOf = kind === 'end' ? endDialog : cancelDialog;
    await button(hikeCard(page, target), kind === 'end' ? 'End hike' : 'Cancel hike').click();
    const dialog = dialogOf(page);
    await expect(dialog).toBeVisible();

    // Hold the real request before it is sent to the server.
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const path = `**/api/hikes/${target.id}/finish`;
    await page.route(path, async (route) => {
      await gate;
      await route.continue();
    });
    const answer = finishResponse(page, target.id);
    const refreshed = listResponse(page);
    refreshed.catch(() => {});
    try {
      const control = kind === 'end' ? backChoice(dialog) : confirmCancel(dialog);
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      // A physical double click never waits for the button to become enabled again.
      await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2, { delay: 50 });
      if (kind === 'end') {
        await expect(savingChoice(dialog)).toBeDisabled();
        await expect(leftChoice(dialog)).toBeDisabled();
        await expect(button(dialog, 'Not now')).toBeDisabled();
      } else {
        await expect(button(dialog, 'Cancelling…')).toBeDisabled();
        await expect(button(dialog, 'Keep the hike')).toBeDisabled();
      }
      // Twice with no click in between: Chromium lets the second Esc close a dialog whose
      // `cancel` event was prevented (#299).
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await expect(dialog).toBeVisible();
      await page.mouse.click(2, 2);
      await expect(dialog).toBeVisible();
      expect(seen).toHaveLength(1);
      await assertNotFinished(target.id);
    } finally {
      release();
    }
    const body = await json(await answer);
    await refreshed;
    expect(body.status).toBe(kind === 'end' ? 'COMPLETED' : 'CANCELLED');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(seen).toHaveLength(1);
    await selectedTab(page, 'Finished', 1);
    if (kind === 'end') await expectCompleted(page, target, body.finishedAt);
    else await expectCancelled(page, target, body.finishedAt);
  });
}

for (const variant of ['end hike', 'cancel hike', 'network error']) {
  test(`S9 — a failed request (${variant}) leaves the hike unchanged and can be retried`, async ({ page, scenario: f }) => {
    const owner = await createUser(f);
    const now = Date.now();
    const cancel = variant === 'cancel hike';
    const target = cancel
      ? await seed(f, owner, { label: 'Planned', departure: now + DAY, back: now + DAY + 4 * HOUR })
      : await seed(f, owner, { label: 'Running' });
    const seen = observeFinish(page);

    await login(page, owner);
    await loadMyHikes(page);
    const dialogOf = cancel ? cancelDialog : endDialog;
    const open = async () => {
      await button(hikeCard(page, target), cancel ? 'Cancel hike' : 'End hike').click();
      await expect(dialogOf(page)).toBeVisible();
    };
    await open();

    const path = `**/api/hikes/${target.id}/finish`;
    const failOnce = async (route) => {
      if (variant === 'network error') await route.abort('failed');
      else {
        await route.fulfill({
          status: 500, contentType: 'application/json',
          body: JSON.stringify({ error: 'InternalServerError', message: 'Unexpected error' }),
        });
      }
    };
    await page.route(path, failOnce);
    if (cancel) await confirmCancel(dialogOf(page)).click();
    else await backChoice(dialogOf(page)).click();
    await expect(dialogOf(page).getByRole('alert')).toHaveText(cancel ? GENERIC_CANCEL : GENERIC_END);
    await expect(dialogOf(page)).toBeVisible();
    expect(seen).toHaveLength(1);
    if (cancel) {
      await expect(button(dialogOf(page), 'Try again')).toBeEnabled();
      await expect(button(dialogOf(page), 'Keep the hike')).toBeEnabled();
    } else {
      await expect(backChoice(dialogOf(page))).toBeEnabled();
      await expect(leftChoice(dialogOf(page))).toBeEnabled();
    }
    await expect(page.getByRole('status')).toHaveCount(0);
    await assertNotFinished(target.id);
    await page.unroute(path, failOnce);

    // Closing after the failure leaves the hike as it was.
    await button(dialogOf(page), cancel ? 'Keep the hike' : 'Not now').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    if (cancel) await expectPlanned(page, target);
    else await expectInProgress(page, target);
    await assertNotFinished(target.id);

    // The retry uses the real backend and finishes the hike once.
    await open();
    const before = Date.now();
    const answer = finishResponse(page, target.id);
    if (cancel) await confirmCancel(dialogOf(page)).click();
    else await backChoice(dialogOf(page)).click();
    const response = await answer;
    const after = Date.now();
    expect((await json(response)).status).toBe(cancel ? 'CANCELLED' : 'COMPLETED');
    expect(seen).toHaveLength(2);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await assertFinishedStored(target.id, { before, after });
    await selectedTab(page, 'Finished', 1);
  });
}

for (const variant of ['completed', 'cancelled']) {
  test(`S10 — a hike already finished elsewhere is not finished again (${variant})`, async ({ page, context, scenario: f }) => {
    const owner = await createUser(f);
    const now = Date.now();
    const cancelled = variant === 'cancelled';
    const target = cancelled
      ? await seed(f, owner, { label: 'Planned', departure: now + DAY, back: now + DAY + 4 * HOUR })
      : await seed(f, owner, { label: 'Running' });

    await login(page, owner);
    await loadMyHikes(page);
    const other = await context.newPage();
    await loadMyHikes(other);

    // The first tab finishes the hike; the second one still shows it as before.
    const first = await finishThroughUi(page, target, cancelled ? 'cancel' : 'back');
    const finishedMoment = await assertFinishedStored(target.id, first);
    if (cancelled) await expectPlanned(other, target);
    else await expectInProgress(other, target);

    const d = cancelled ? cancelDialog(other) : endDialog(other);
    await button(hikeCard(other, target), cancelled ? 'Cancel hike' : 'End hike').click();
    await expect(d).toBeVisible();
    const answer = finishResponse(other, target.id);
    if (cancelled) await confirmCancel(d).click();
    else await backChoice(d).click();
    const response = await answer;
    expect(response.status()).toBe(409);
    expect(await response.json()).toMatchObject({
      code: 'HIKE_ALREADY_FINISHED',
      details: { hike: { destination: target.destination, status: cancelled ? 'CANCELLED' : 'COMPLETED', finishedAt: local(finishedMoment) } },
    });

    const state = dialogByTitle(other, 'Hike already finished');
    await expect(state).toBeVisible();
    await expect(state).toContainText(`This hike is already ${cancelled ? 'cancelled' : 'completed'} (${momentText(local(finishedMoment))}).`);
    await expect(state.getByRole('button')).toHaveCount(1);
    await expect(button(state, 'Close')).toBeVisible();

    const refreshed = listResponse(other);
    refreshed.catch(() => {});
    await button(state, 'Close').click();
    await refreshed;
    await expect(other.getByRole('dialog')).toHaveCount(0);
    await selectedTab(other, 'Finished', 1);
    if (cancelled) await expectCancelled(other, target, local(finishedMoment));
    else await expectCompleted(other, target, local(finishedMoment));
    // The first request decided: the moment was not written again.
    expect((await row(target.id)).finished_at.getTime()).toBe(finishedMoment);
  });
}

for (const kind of ['end', 'cancel']) {
  test(`S11 — a hike that has disappeared cannot be finished (${kind === 'end' ? 'End hike' : 'Cancel hike'})`, async ({ page, scenario: f }) => {
    const owner = await createUser(f);
    const now = Date.now();
    const target = kind === 'end'
      ? await seed(f, owner, { label: 'Running' })
      : await seed(f, owner, { label: 'Planned', departure: now + DAY, back: now + DAY + 4 * HOUR });

    await login(page, owner);
    await loadMyHikes(page);
    await sql('DELETE FROM hike WHERE id = $1', [target.id]);

    await button(hikeCard(page, target), kind === 'end' ? 'End hike' : 'Cancel hike').click();
    const first = kind === 'end' ? endDialog(page) : cancelDialog(page);
    await expect(first).toBeVisible();
    const answer = finishResponse(page, target.id);
    if (kind === 'end') await backChoice(first).click();
    else await confirmCancel(first).click();
    expect((await answer).status()).toBe(404);

    const missing = dialogByTitle(page, 'Hike not found');
    await expect(missing).toBeVisible();
    await expect(missing.getByRole('alert')).toHaveText('This hike cannot be found. Reload the page.');
    await expect(missing.getByRole('button')).toHaveCount(1);
    const refreshed = listResponse(page);
    refreshed.catch(() => {});
    await button(missing, 'Close').click();
    await refreshed;
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(heading(page, 'No registered hikes')).toBeVisible();
    await expect(hikeCard(page, target)).toHaveCount(0);
  });
}

test('S12 — an expired session returns to the login', async ({ page, scenario: f }) => {
  const owner = await createUser(f);
  const target = await seed(f, owner, { label: 'Running' });

  await login(page, owner);
  await loadMyHikes(page);
  await button(hikeCard(page, target), 'End hike').click();
  await expect(endDialog(page)).toBeVisible();
  await sql('DELETE FROM session WHERE user_id = $1', [owner.id]);

  const answer = finishResponse(page, target.id);
  await backChoice(endDialog(page)).click();
  expect((await answer).status()).toBe(401);
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole('status')).toContainText('Log in to see your hikes.');
  await assertNotFinished(target.id);

  await page.getByLabel('Email', { exact: true }).fill(owner.email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await Promise.all([responseFor(page, '/api/auth/login', 'POST'), button(page, 'Log in').click()]);
  await expect(page).toHaveURL(/\/hikes$/);
  await expect(heading(page, 'My hikes')).toBeVisible();
  await expectInProgress(page, target);
  await assertNotFinished(target.id);
});

// ---- the effects on the staff page and on a new registration ----

const activeList = (page) => page.getByRole('list', { name: 'Active hikes', exact: true });
const activeCard = (page, h) => activeList(page).getByRole('listitem', {
  name: `${h.owner.firstName} ${h.owner.lastName}, hike to ${h.destination}`, exact: true,
});
async function openActive(page) {
  const [response] = await Promise.all([responseFor(page, '/api/staff/hikes/active'), page.goto('/hikes/active')]);
  await json(response);
  await expect(heading(page, 'Active hikes')).toBeVisible();
  await expect(page.getByText('Loading the active hikes…')).toHaveCount(0);
}
async function refreshActive(page) {
  const [response] = await Promise.all([responseFor(page, '/api/staff/hikes/active'), button(page, 'Refresh').click()]);
  await json(response);
  await expect(page.getByText('Loading the active hikes…')).toHaveCount(0);
}
const noStaffFinishControls = (page) => expect(page.getByRole('main')
  .getByRole('button', { name: /end hike|cancel hike|finish|complete/i })).toHaveCount(0);

for (const variant of ['completed', 'cancelled']) {
  test(`S13 — a finished hike leaves the active hikes of the staff (${variant})`, async ({ page, browser, scenario: f }) => {
    const staff = await createUser(f, 'EMPLOYEE');
    const hiker = await createUser(f);
    const comparison = await createUser(f);
    const now = Date.now();
    const cancelled = variant === 'cancelled';
    const target = cancelled
      ? await seed(f, hiker, { label: 'Planned', departure: now + DAY, back: now + DAY + 4 * HOUR })
      : await seed(f, hiker, { label: 'Running' });
    const other = await seed(f, comparison, { label: 'Comparison' });

    await login(page, staff);
    await openActive(page);
    await expect(activeCard(page, other)).toBeVisible();
    await expect(activeCard(page, target)).toHaveCount(cancelled ? 0 : 1);
    await noStaffFinishControls(page);

    const context = await otherContext(browser, page.viewportSize());
    try {
      const mine = await context.newPage();
      await login(mine, hiker);
      await loadMyHikes(mine);
      await finishThroughUi(mine, target, cancelled ? 'cancel' : 'back');
      await selectedTab(mine, 'Finished', 1);
    } finally {
      await context.close();
    }

    await refreshActive(page);
    await expect(activeCard(page, other)).toBeVisible();
    await expect(activeCard(page, target)).toHaveCount(0);
    await noStaffFinishControls(page);
    await assertNotFinished(other.id);
  });
}

// ---- Register a hike after finishing (the real form, as in MH-20) ----

const registerDialog = (page) => page.getByRole('dialog', { name: 'Register a hike', exact: true });
const field = (d, name) => d.getByRole('textbox', { name, exact: true });
async function setTime(page, d, name, value) {
  await button(d, `${name}, time`).click();
  const picker = page.getByRole('dialog', { name: `Choose ${name.toLowerCase()} time`, exact: true });
  await expect(picker).toBeVisible();
  await picker.getByRole('listbox', { name: `${name} hour`, exact: true }).selectOption(value.slice(0, 2));
  await picker.getByRole('listbox', { name: `${name} minute`, exact: true }).selectOption(value.slice(3));
  await button(picker, 'Done').click();
  await expect(picker).toBeHidden();
  await expect(button(d, `${name}, time`)).toHaveText(value);
}
async function fillRegistration(page, { destination, route, departureAt, returnAt }) {
  await button(page, 'Register a hike').first().click();
  const d = registerDialog(page);
  await expect(d).toBeVisible();
  await field(d, 'Hike destination').fill(destination);
  await field(d, 'Route').fill(route);
  for (const [label, moment] of [['Departure', departureAt], ['Expected return', returnAt]]) {
    await d.getByLabel(`${label}, day`, { exact: true }).fill(moment.slice(0, 10));
    await setTime(page, d, label, moment.slice(11));
  }
  return d;
}

for (const variant of ['completed hike in progress', 'cancelled planned hike']) {
  test(`S14 — a finished hike frees its time for a new registration (${variant})`, async ({ page, scenario: f }) => {
    const owner = await createUser(f);
    const now = Date.now();
    const cancelled = variant === 'cancelled planned hike';
    // Hike in progress: left an hour ago, back in three. Planned: tomorrow 09:00-13:00 hut time.
    const day = local(now + DAY).slice(0, 10);
    const target = cancelled
      ? await seed(f, owner, { label: 'Planned', departure: at(day, '09:00'), back: at(day, '13:00') })
      : await seed(f, owner, { label: 'Running', departure: now - HOUR, back: now + 3 * HOUR });
    // The form offers five-minute steps: start at the next one, at least ten minutes ahead.
    const departure = ceilToFive(now + 10 * MINUTE);
    const interval = cancelled
      ? { departureAt: target.departureAt, returnAt: target.returnAt }
      : { departureAt: local(departure), returnAt: local(departure + 2 * HOUR) };
    const destination = `New hike ${f.token}`;
    const registration = { destination, route: `Route ${f.token}`, ...interval };
    await login(page, owner);
    await loadMyHikes(page);

    // While the hike is not finished the time is taken.
    let d = await fillRegistration(page, registration);
    // MH-23: Review hike opens Check your hike, where Register hike sends the hike.
    await button(d, 'Review hike').click();
    let review = dialogByTitle(page, 'Check your hike');
    const refused = responseFor(page, '/api/hikes', 'POST');
    await button(review, 'Register hike').click();
    const refusal = await refused;
    expect(refusal.status()).toBe(409);
    expect(await refusal.json()).toMatchObject({ code: 'HIKE_OVERLAP', details: { hike: { destination: target.destination } } });
    await expect(review.getByRole('alert')).toContainText(`overlap your hike to ${target.destination}`);
    // Esc goes back from the review to the form, a second Esc closes the form.
    await page.keyboard.press('Escape');
    await expect(review).toHaveCount(0);
    await expect(registerDialog(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(registerDialog(page)).toHaveCount(0);

    await finishThroughUi(page, target, cancelled ? 'cancel' : 'back');
    await selectedTab(page, 'Finished', 1);

    d = await fillRegistration(page, registration);
    await button(d, 'Review hike').click();
    review = dialogByTitle(page, 'Check your hike');
    const created = responseFor(page, '/api/hikes', 'POST');
    await button(review, 'Register hike').click();
    expect((await created).status()).toBe(201);
    await expect(registerDialog(page)).toHaveCount(0);
    await expect(note(page, `Your hike to ${destination} is registered.`)).toBeVisible();
    // The new hike is planned; the finished one stays in Finished.
    await selectedTab(page, 'Planned', 1);
    await expectPlanned(page, { destination });
    await tab(page, 'Finished', 1).click();
    await expect(hikeCard(page, target)).toBeVisible();
    await expectTabs(page, { inProgress: 0, planned: 1, finished: 1 });
  });
}

// ---- the finish dialogs on a phone ----

test.describe('phone dialogs', () => {
  test.use({ viewport: PHONE });

  for (const state of ['end', 'cancel', 'failed', 'already finished']) {
    test(`S15 — the finish dialog is centred on a phone (${state})`, async ({ page, scenario: f }) => {
      const owner = await createUser(f);
      const now = Date.now();
      const running = await seed(f, owner, { label: 'Running' });
      const planned = await seed(f, owner, { label: 'Planned', departure: now + DAY, back: now + DAY + 4 * HOUR });

      await login(page, owner);
      await loadMyHikes(page);
      expect(page.viewportSize()).toEqual(PHONE);

      let dialog;
      if (state === 'cancel') {
        await tab(page, 'Planned', 1).click();
        await button(hikeCard(page, planned), 'Cancel hike').click();
        dialog = cancelDialog(page);
      } else {
        await button(hikeCard(page, running), 'End hike').click();
        dialog = endDialog(page);
      }
      await expect(dialog).toBeVisible();

      if (state === 'failed') {
        const path = `**/api/hikes/${running.id}/finish`;
        await page.route(path, (route) => route.fulfill({
          status: 500, contentType: 'application/json',
          body: JSON.stringify({ error: 'InternalServerError', message: 'Unexpected error' }),
        }));
        await backChoice(dialog).click();
        await expect(dialog.getByRole('alert')).toHaveText(GENERIC_END);
      } else if (state === 'already finished') {
        await sql('UPDATE hike SET finished_at = $2 WHERE id = $1', [running.id, new Date(minuteOf(Date.now()))]);
        await backChoice(dialog).click();
        dialog = dialogByTitle(page, 'Hike already finished');
        await expect(dialog).toBeVisible();
      }

      // A small dialog in the middle of the screen, not a sheet at the bottom.
      const box = await dialog.boundingBox();
      expect(box).not.toBeNull();
      expect(Math.abs(box.x + box.width / 2 - PHONE.width / 2)).toBeLessThanOrEqual(8);
      expect(Math.abs(box.y + box.height / 2 - PHONE.height / 2)).toBeLessThanOrEqual(8);
      expect(box.x).toBeGreaterThan(0);
      expect(box.x + box.width).toBeLessThan(PHONE.width);
      expect(box.y).toBeGreaterThan(0);
      expect(box.y + box.height).toBeLessThan(PHONE.height);
      await expect(dialog.getByRole('button').first()).toBeInViewport();
      for (const control of await dialog.getByRole('button').all()) await expect(control).toBeInViewport();

      // Closing returns to the list.
      const close = state === 'end' ? 'Not now' : state === 'cancel' ? 'Keep the hike' : state === 'failed' ? 'Not now' : 'Close';
      const closing = state === 'already finished' ? listResponse(page) : null;
      closing?.catch(() => {});
      await button(dialog, close).click();
      await closing;
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(heading(page, 'My hikes')).toBeVisible();
      if (state === 'end' || state === 'cancel' || state === 'failed') await assertNotFinished(running.id, planned.id);
    });
  }
});
