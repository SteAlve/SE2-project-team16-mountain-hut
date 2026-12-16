// MH-23 acceptance coverage from docs/e2e-definitions/MH-23-register-party-members-e2e-scenarios.md.
// Real browser, API, PostgreSQL and Mailpit: the confirmation email has the Party size row, so Mailpit is required.
// Controlled responses are used only where the scenario says so: S10 and S14 make the first request fail or hold
// it. Everything else uses the real backend, the conflicts of S15 and the expired session of S17 included.
// The launcher runs the backend on the real host clock, so these tests cannot pin server time: departures are well
// before or after now, S15 moves the departure in the database and S16 moves only the browser clock. The exact
// departure instant is left to the backend tests.
// The MH-24 job runs every minute in the E2E server: every in-progress fixture has its expected return in the
// future or less than two hours in the past, so no alert and no email is raised.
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
const PASSWORD = 'quota-e2e-mh23';
const BASE_URL = 'http://localhost:5173';
const HUT = 'Rifugio Alpe Lunga';
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const HIKES_API = '/api/hikes';
const ACTIVE_API = '/api/staff/hikes/active';

const FORM_SUBTITLE = 'Tell the hut where you are going and when you plan to be back. You can review your hike before registering.';
const EDIT_SUBTITLE = 'Update the party information before your hike starts. Route and timing are read-only.';
const READ_ONLY_SUBTITLE = 'Your saved party information is now read-only. Your changes were not saved.';
const NOT_SAVED_YET = 'Nothing is saved yet.';
const NOT_SAVED = 'Nothing has been saved.';
const GENERIC = `Something went wrong on our side. Try again in a minute. ${NOT_SAVED}`;
const UNFINISHED = 'Finish or discard the member details you are entering before continuing.';
const UNKNOWN_TOTAL = 'Total party size not specified.';
const INCLUDED = 'You are already included in the total.';
const AT_MOST = 'At most 100 people.';
const IS_CONTACT = 'You are already in the party as its contact. Specify the details of a companion.';
const NO_DETAILS = 'No additional party member details provided.';
const EVERYONE = 'Details provided for everyone.';
const COMPANIONS = 'Specify the details you know about your companions.';
const STARTED = 'This hike has already started. Party details can no longer be updated.';
const FINISHED = 'This hike has already been finished. Party details can no longer be updated.';
const MISSING = 'This hike is no longer available. Your changes were not saved.';
const NO_PHONE = 'Phone not provided';
const UPDATED = (destination) => `Party details for your hike to ${destination} have been updated.`;
const REGISTERED = (destination, email) => `Your hike to ${destination} is registered. We emailed the confirmation to ${email}.`;

// The companions of the scenarios. Each test uses each name once, so rows and emails can be told apart.
const SARA = { firstName: 'Sara', lastName: 'Verdi', phone: '+39 333 123 4567' };
const MARCO = { firstName: 'Marco', lastName: 'Neri', phone: null };
const ANNA = { firstName: 'Anna', lastName: 'Bruni', phone: '+39 347 555 0101' };
const BRUNO = { firstName: 'Bruno', lastName: 'Conti', phone: null };
const CARLA = { firstName: 'Carla', lastName: 'Dini', phone: null };
const DARIO = { firstName: 'Dario', lastName: 'Esposito', phone: '+41 79 555 01 02' };
const ELENA = { firstName: 'Elena', lastName: 'Fabbri', phone: null };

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
  expect(MAILPIT, 'Set MAILPIT_URL and route the backend SMTP to Mailpit: the email checks are mandatory').toBeTruthy();
  expect(process.env.SMTP_HOST ?? fileEnv.SMTP_HOST, 'Point the backend SMTP transport at Mailpit').toBeTruthy();
  expect((await request.get(`${MAILPIT}/api/v1/info`)).ok(), 'Mailpit must be reachable').toBe(true);
  return { url, name };
}

const at = (day, time) => clock.at(day, time, ZONE).getTime();
const local = (time) => clock.localDateTime(time, ZONE);
const minuteOf = (time) => Math.floor(time / MINUTE) * MINUTE;
const esc = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fullName = ({ firstName, lastName }) => `${firstName} ${lastName}`;
const positioned = (members) => members.map((member, i) => ({ position: i + 1, ...member }));

function addDays(day, offset) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}
function dayText(date) {
  const day = new Date(`${date}T12:00:00Z`);
  return `${WEEKDAYS[day.getUTCDay()]} ${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]}`;
}
// 'Sat 17 Jul · 15:10', as the client writes a 'YYYY-MM-DDTHH:MM' moment.
const momentText = (moment) => `${dayText(moment.slice(0, 10))} · ${moment.slice(11, 16)}`;

// ---------- Mailpit ----------

async function mailSearch(request, query) {
  const found = await request.get(`${MAILPIT}/api/v1/search`, { params: { query, limit: 100 } });
  expect(found.ok(), await found.text()).toBe(true);
  const { messages } = await found.json();
  return messages ?? [];
}
const mailbox = async (request, user) => (await mailSearch(request, `to:"${user.email}"`)).map(({ ID }) => ID).sort();
const subject = (destination) => `Your hike is registered: ${destination}`;

// The one registration email of the hike, read in full.
async function registrationMail(request, user, destination) {
  let found = [];
  await expect.poll(async () => {
    found = (await mailSearch(request, `to:"${user.email}"`)).filter((message) => message.Subject === subject(destination));
    return found.length;
  }, { timeout: 10_000, message: `Exactly one registration email to ${user.email}` }).toBe(1);
  const response = await request.get(`${MAILPIT}/api/v1/message/${found[0].ID}`);
  expect(response.ok(), await response.text()).toBe(true);
  const message = await response.json();
  expect(message.To.map(({ Address }) => Address)).toEqual([user.email]);
  return message;
}

// The row Party size is right below Name, in the text and in the HTML, and the email names no companion.
function expectPartyRow(message, label, hidden = []) {
  const lines = message.Text.split(/\r?\n/);
  const name = lines.findIndex((line) => line.startsWith('Name: '));
  expect(name, 'The email has the Name row').toBeGreaterThan(-1);
  expect(lines[name + 1]).toBe(`Party size: ${label}`);
  expect(lines.filter((line) => line.startsWith('Party size'))).toHaveLength(1);
  expect(message.HTML).toMatch(new RegExp(`>Name</td>[\\s\\S]*?</tr>\\s*<tr>\\s*<td[^>]*>Party size</td>\\s*<td[^>]*>${esc(label)}</td>`));
  for (const text of ['identified', ...hidden]) {
    expect(message.Text, `The email does not contain ${text}`).not.toContain(text);
    expect(message.HTML, `The email does not contain ${text}`).not.toContain(text);
  }
}
const companionTexts = (members) => members.flatMap(({ firstName, lastName, phone }) => [firstName, lastName, phone].filter(Boolean));

// ---------- fixtures ----------

async function deleteFixtures(f) {
  if (!f.users.length && !f.destinations.length) return;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // A hike saved under a wrong account is found by its unique destination. Its members go with it (cascade).
    const owned = 'SELECT id FROM hike WHERE hiker_id = ANY($1::integer[]) OR destination = ANY($2::text[])';
    await client.query(`DELETE FROM hike_alert WHERE hike_id IN (${owned})`, [f.users, f.destinations]);
    await client.query('DELETE FROM hike WHERE hiker_id = ANY($1::integer[]) OR destination = ANY($2::text[])', [f.users, f.destinations]);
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

// The mail of the fixture accounts, and any mail that names this test's token (its destinations carry it).
async function deleteFixtureMail(request, f) {
  const found = (await Promise.all([
    ...f.emails.map((email) => mailSearch(request, `to:"${email}"`)),
    mailSearch(request, `"${f.token}"`),
  ])).flat();
  const ids = [...new Set(found.map(({ ID }) => ID))];
  if (!ids.length) return;
  expect(ids.every((id) => typeof id === 'string' && /^[A-Za-z0-9_-]+$/.test(id)), 'Mailpit returned an invalid ID').toBe(true);
  const removed = await request.delete(`${MAILPIT}/api/v1/messages`, { data: { IDs: ids } });
  expect(removed.ok(), await removed.text()).toBe(true);
}

const test = base.extend({
  scenario: async ({ request }, use) => {
    const now = Date.now(); // The launcher runs the backend on this host's real clock.
    const f = { token: randomUUID(), sequence: 0, users: [], emails: [], destinations: [], now };
    // A registration through the form is a week ahead, 09:00-13:00 hut time, unless the test says otherwise.
    f.day = addDays(local(now).slice(0, 10), 7);
    try {
      await use(f);
    } finally {
      try {
        await deleteFixtures(f);
      } finally {
        if (MAILPIT) await deleteFixtureMail(request, f);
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
  // Migration 010_hike_party.sql must be applied.
  await sql('SELECT id, party_size, finished_at FROM hike LIMIT 0');
  await sql('SELECT hike_id, position, first_name, last_name, phone FROM hike_party_member LIMIT 0');
  const { hash } = await import('../../server/src/passwordHasher.js');
  passwordHash = await hash(PASSWORD);
});
test.afterAll(async () => { if (pool) await pool.end(); });

async function createUser(f, { role = 'HIKER', phone = null } = {}) {
  const firstName = `E2E ${++f.sequence}`;
  const lastName = `MH23 ${f.token.slice(0, 8)}`;
  const email = `mh23-${f.token}-${f.sequence}@example.com`;
  const [{ id }] = await sql(`INSERT INTO app_user (first_name, last_name, email, phone, role, password_hash)
    VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`, [firstName, lastName, email, phone, role, passwordHash]);
  f.users.push(id);
  f.emails.push(email);
  return { id, firstName, lastName, email, phone, role };
}

// The data of a hike with a unique destination. The default is the hike registered through the form.
function newHike(f, label, details = {}) {
  const marker = `${++f.sequence} ${f.token}`;
  const hike = {
    destination: `${label} ${marker}`, route: `Ridge path ${marker}`, passagePoints: [],
    departureAt: `${f.day}T09:00`, returnAt: `${f.day}T13:00`, ...details,
  };
  f.destinations.push(hike.destination);
  return hike;
}

// A hike inserted directly, with its party: `departure`, `back` and `finished` are instants (milliseconds).
// The default is a hike in progress, not overdue: it left an hour ago and is back in an hour.
async function seed(f, owner, {
  label = 'Summit', departure, back, finished = null, passagePoints = [], partySize = null, members = [],
} = {}) {
  const leaves = minuteOf(departure ?? Date.now() - HOUR);
  const returns = minuteOf(back ?? leaves + 2 * HOUR);
  const hike = newHike(f, label, { passagePoints, departureAt: local(leaves), returnAt: local(returns) });
  const [{ id }] = await sql(`INSERT INTO hike (hiker_id, start_point, destination, route, passage_points,
    departure_at, return_at, finished_at, party_size) VALUES ($1, NULL, $2, $3, $4, $5, $6, $7, $8) RETURNING id`, [
    owner.id, hike.destination, hike.route, passagePoints,
    new Date(leaves), new Date(returns), finished === null ? null : new Date(finished), partySize,
  ]);
  for (const [i, member] of members.entries()) {
    await sql(`INSERT INTO hike_party_member (hike_id, position, first_name, last_name, phone)
      VALUES ($1, $2, $3, $4, $5)`, [id, i + 1, member.firstName, member.lastName, member.phone]);
  }
  return { id, owner, ...hike, departure: leaves, back: returns, finished, partySize, members };
}
const planned = (f, owner, details = {}) => seed(f, owner, {
  label: 'Planned', departure: Date.now() + DAY, back: Date.now() + DAY + 4 * HOUR, ...details,
});

// The saved party of a hike: its size and its member rows in order.
async function savedParty(id) {
  const [hike] = await sql('SELECT party_size FROM hike WHERE id = $1', [id]);
  const members = await sql(`SELECT position, first_name AS "firstName", last_name AS "lastName", phone
    FROM hike_party_member WHERE hike_id = $1 ORDER BY position`, [id]);
  return { partySize: hike?.party_size ?? null, members };
}
// Everything of a hike but its party: route, passage points, times and finish.
const hikeRow = async (id) => (await sql(`SELECT id, hiker_id, start_point, destination, route, passage_points,
  departure_at, return_at, finished_at FROM hike WHERE id = $1`, [id]))[0];
const hikesOf = (owner) => sql('SELECT id, destination, party_size FROM hike WHERE hiker_id = $1 ORDER BY id', [owner.id]);

// ---------- requests ----------

const isApi = (request, path, method) => request.method() === method && new URL(request.url()).pathname === path;
const responseFor = (page, path, method = 'GET') => page.waitForResponse((response) => isApi(response.request(), path, method));
const listResponse = (page) => responseFor(page, HIKES_API);
const partyPath = (id) => `/api/hikes/${id}/party`;

// Every request that could save a hike or a party, with its body, also when it is failed or held by a route.
function observeWrites(page) {
  const writes = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (request.method() !== 'GET' && pathname.startsWith(HIKES_API)) {
      writes.push({ method: request.method(), path: pathname, body: request.postDataJSON() });
    }
  });
  return writes;
}

async function json(response, status = 200) {
  expect(response.status(), await response.text()).toBe(status);
  return response.json();
}

// ---------- locators ----------

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const heading = (scope, name) => scope.getByRole('heading', { name, exact: true });
const field = (scope, name) => scope.getByRole('textbox', { name, exact: true });
const dialogNamed = (page, name) => page.getByRole('dialog', { name, exact: true });
const registerDialog = (page) => dialogNamed(page, 'Register a hike');
const reviewDialog = (page) => dialogNamed(page, 'Check your hike');
const stepper = (scope) => scope.getByRole('spinbutton', { name: 'Party size', exact: true });
const addMember = (scope) => button(scope, '+ Specify member details');
const memberList = (scope) => scope.getByRole('list', { name: 'Additional party members', exact: true });
const memberRows = (scope) => memberList(scope).locator(':scope > li');
const contactRow = (scope) => scope.getByText('Party contact', { exact: true }).locator('..');
const counter = (scope) => scope.getByRole('status').filter({ hasText: /^\d+ (?:identified|of \d+ members?)$/ });
const partyHeading = (scope) => scope.getByRole('heading', { name: /^Party members\s+Optional$/i });
const editMember = (scope, member) => button(scope, `Edit details for ${fullName(member)}`);
const removeMember = (scope, member) => button(scope, `Remove details for ${fullName(member)}`);
const memberControls = (scope) => scope.getByRole('button', { name: /^(?:Edit|Remove) details for / });
const note = (page, text) => page.getByRole('status').filter({ hasText: text });

const tablist = (page) => page.getByRole('tablist', { name: 'Your hikes', exact: true });
const tab = (page, name) => tablist(page).getByRole('tab', { name: new RegExp(`^${name} \\d+$`) });
const myList = (page) => page.getByRole('list', { name: 'Your hikes', exact: true });
const hikeCard = (page, h) => myList(page).getByRole('listitem', { name: `Hike to ${h.destination}`, exact: true });
const footer = (card) => card.locator('footer');
const sizeLabel = (card) => card.getByText(/^(?:At least )?\d+ (?:person|people)$/);
const partyToggle = (card) => card.getByRole('button', { name: /(?:Show|Hide) party members/ });
const partyNotes = (scope) => scope.getByText(/^(?:Total party size not specified\.|\d+ additional members? — details not provided\.)$/);
const goodToKnow = (page) => page.getByRole('complementary', { name: 'Good to know' });

const activeList = (page) => page.getByRole('list', { name: 'Active hikes', exact: true });
const activeCard = (page, h) => activeList(page).getByRole('listitem', {
  name: `${fullName(h.owner)}, hike to ${h.destination}`, exact: true,
});
const peopleCount = (page) => page.getByRole('main').getByText(/^\d+ hikes? · (?:at least )?\d+ (?:person|people)$/);

// The footer note of the review is shown on a desktop only.
const isDesktop = (page) => page.viewportSize().width >= 992;
async function expectFooterNote(page, r, text) {
  if (isDesktop(page)) await expect(r.getByText(text, { exact: true })).toBeVisible();
}

// ---------- pages ----------

async function login(page, user) {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(user.email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  const [response] = await Promise.all([responseFor(page, '/api/auth/login', 'POST'), button(page, 'Log in').click()]);
  expect(await json(response)).toMatchObject({ id: user.id, role: user.role });
  await expect(page).toHaveURL(user.role === 'HIKER' ? /\/book$/ : /\/slots$/);
}

async function loadMyHikes(page, via = 'goto') {
  const [response] = await Promise.all([listResponse(page), via === 'reload' ? page.reload() : page.goto('/hikes')]);
  const list = await json(response);
  await expect(heading(page, 'My hikes')).toBeVisible();
  await expect(page.getByText('Loading your hikes…')).toHaveCount(0);
  return list;
}

async function openActive(page) {
  const [response] = await Promise.all([responseFor(page, ACTIVE_API), page.goto('/hikes/active')]);
  const list = await json(response);
  await expect(heading(page, 'Active hikes')).toBeVisible();
  await expect(page.getByText('Loading the active hikes…')).toHaveCount(0);
  return list;
}

// ---------- the registration form (MH-20) ----------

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
async function setTimes(page, d, { departureAt, returnAt }) {
  for (const [label, moment] of [['Departure', departureAt], ['Expected return', returnAt]]) {
    await d.getByLabel(`${label}, day`, { exact: true }).fill(moment.slice(0, 10));
    await setTime(page, d, label, moment.slice(11));
  }
}
async function openRegistration(page) {
  await button(page, 'Register a hike').click();
  const d = registerDialog(page);
  await expect(d).toBeVisible();
  return d;
}
async function fillForm(page, d, h) {
  await field(d, 'Hike destination').fill(h.destination);
  await field(d, 'Route').fill(h.route);
  await setTimes(page, d, h);
  for (const [i, point] of h.passagePoints.entries()) {
    await button(d, 'Add a passage point').click();
    await field(d, `Passage point ${i + 1}`).fill(point);
  }
}
async function expectForm(d, h) {
  await expect(field(d, 'Hike destination')).toHaveValue(h.destination);
  await expect(field(d, 'Route')).toHaveValue(h.route);
  for (const [label, moment] of [['Departure', h.departureAt], ['Expected return', h.returnAt]]) {
    await expect(d.getByLabel(`${label}, day`, { exact: true })).toHaveValue(moment.slice(0, 10));
    await expect(button(d, `${label}, time`)).toHaveText(moment.slice(11));
  }
  for (const [i, point] of h.passagePoints.entries()) await expect(field(d, `Passage point ${i + 1}`)).toHaveValue(point);
}
async function reviewHike(page, d) {
  await button(d, 'Review hike').click();
  const r = reviewDialog(page);
  await expect(r).toBeVisible();
  await expect(registerDialog(page)).toHaveCount(0);
  return r;
}
async function reachReview(page, h) {
  const d = await openRegistration(page);
  await fillForm(page, d, h);
  return reviewHike(page, d);
}
// The POST body the client sends for the hike and its party.
const registration = (h, partySize, partyMembers) => ({
  destination: h.destination, route: h.route, passagePoints: h.passagePoints,
  departureAt: h.departureAt, returnAt: h.returnAt, partySize, partyMembers,
});

// Register hike in the review; returns the saved hike once the dialog is closed and the list is loaded again.
async function registerFromReview(page, r, owner) {
  const refreshed = listResponse(page);
  refreshed.catch(() => {});
  const [response] = await Promise.all([responseFor(page, HIKES_API, 'POST'), button(r, 'Register hike').click()]);
  const saved = await json(response, 201);
  await json(await refreshed);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(note(page, 'is registered.')).toHaveText(REGISTERED(saved.destination, owner.email));
  return saved;
}

// ---------- the review and its party editor ----------

// The read-only part of Check your hike: the times, the destination and the route.
async function expectSummary(r, h, { registering }) {
  await expect(heading(r, 'Review hike')).toBeVisible();
  await expect(r.getByRole('term')).toHaveText(['Departure', 'Expected return', registering ? 'Destination' : 'Hike destination']);
  await expect(r.getByRole('definition')).toHaveText([momentText(h.departureAt), momentText(h.returnAt), h.destination]);
  await expect(heading(r, 'Hike route')).toBeVisible();
  await expect(r.getByText('Route description', { exact: true })).toBeVisible();
  // Text matching turns the line breaks of a route into spaces.
  await expect(r.getByText(h.route.replace(/\s+/g, ' '), { exact: true })).toBeVisible();
  await expect(r.getByRole('list', { name: 'Planned route', exact: true }).getByRole('listitem'))
    .toHaveText([HUT, ...h.passagePoints, h.destination, `Return to ${HUT}`]);
  await expect(partyHeading(r)).toBeVisible();
  await expect(r.getByText(COMPANIONS, { exact: true })).toBeVisible();
}

async function expectContact(scope, user, you = true) {
  await expect(contactRow(scope).locator('p'))
    .toHaveText([`${fullName(user)}${you ? ' (You)' : ''}`, user.phone ?? NO_PHONE, 'Party contact']);
}
async function expectMembers(scope, members) {
  if (!members.length) {
    await expect(memberList(scope)).toHaveCount(0);
    return;
  }
  await expect(memberRows(scope)).toHaveCount(members.length);
  for (const [i, member] of members.entries()) {
    await expect(memberRows(scope).nth(i).locator('p')).toHaveText([fullName(member), member.phone ?? NO_PHONE]);
  }
}

// The party editor of the review: the total, the contact, the companions and the counter.
async function expectDraft(r, { contact, partySize, members }) {
  const known = partySize !== null;
  const identified = 1 + members.length;
  await expect(button(r, 'Not specified')).toHaveAttribute('aria-pressed', String(!known));
  await expect(button(r, 'Specify number')).toHaveAttribute('aria-pressed', String(known));
  if (known) {
    await expect(stepper(r)).toHaveValue(String(partySize));
    await expect(stepper(r)).toHaveAttribute('aria-valuemin', String(identified));
    await expect(r.getByText(INCLUDED, { exact: true })).toBeVisible();
    await expect(r.getByText(UNKNOWN_TOTAL, { exact: true })).toHaveCount(0);
  } else {
    await expect(stepper(r)).toHaveCount(0);
    await expect(r.getByText(INCLUDED, { exact: true })).toHaveCount(0);
    await expect(r.getByText(UNKNOWN_TOTAL, { exact: true })).toBeVisible();
  }
  await expectContact(r, contact);
  await expectMembers(r, members);
  await expect(counter(r)).toHaveText(known
    ? `${identified} of ${partySize} ${partySize === 1 ? 'member' : 'members'}`
    : `${identified} identified`);
}

const formOpen = (r) => heading(r, 'Specify member details');
async function expectFormClosed(r) {
  await expect(field(r, 'First name')).toHaveCount(0);
  await expect(addMember(r)).toBeVisible();
}
async function expectEmptyForm(r) {
  await expect(formOpen(r)).toBeVisible();
  for (const name of ['First name', 'Last name', 'Phone (optional)']) {
    await expect(field(r, name)).toHaveValue('');
    await expect(field(r, name)).not.toHaveAttribute('aria-invalid', 'true');
  }
}

async function specifyNumber(r, total) {
  await button(r, 'Specify number').click();
  await expect(button(r, 'Specify number')).toHaveAttribute('aria-pressed', 'true');
  if (total !== undefined) await setTotal(r, total);
}
async function setTotal(r, total) {
  const value = Number(await stepper(r).inputValue());
  for (let n = value; n < total; n += 1) await button(r, 'One more').click();
  for (let n = value; n > total; n -= 1) await button(r, 'One fewer').click();
  await expect(stepper(r)).toHaveValue(String(total));
}
// Opens the member form when it is closed, fills it and confirms it. `typed` is what the hiker types, when it
// differs from the member (spaces around the names).
async function specifyMember(r, member, { typed = member, confirm = 'button' } = {}) {
  await expect(addMember(r).or(formOpen(r))).toBeVisible();
  if (await addMember(r).isVisible()) await addMember(r).click();
  await expect(formOpen(r)).toBeVisible();
  await field(r, 'First name').fill(typed.firstName);
  await field(r, 'Last name').fill(typed.lastName);
  await field(r, 'Phone (optional)').fill(typed.phone ?? '');
  if (confirm === 'enter') await field(r, 'Last name').press('Enter');
  else await button(r, 'Specify details').click();
}

// The review of a refused save: the saved party, read-only, and only Close.
async function expectReadOnly(r, { contact, sizeText, members, alert }) {
  await expect(r.getByRole('alert')).toHaveText(alert);
  await expect(r.getByText(READ_ONLY_SUBTITLE, { exact: true })).toBeVisible();
  await expect(r.getByText('Saved party details', { exact: true })).toBeVisible();
  await expect(r.getByText(sizeText, { exact: true })).toBeVisible();
  await expect(button(r, 'Not specified')).toHaveCount(0);
  await expect(button(r, 'Specify number')).toHaveCount(0);
  await expect(stepper(r)).toHaveCount(0);
  await expect(r.getByRole('textbox')).toHaveCount(0);
  await expect(addMember(r)).toHaveCount(0);
  await expect(memberControls(r)).toHaveCount(0);
  await expectContact(r, contact);
  await expectMembers(r, members);
  await expect(r.getByRole('button')).toHaveCount(1);
  await expect(button(r, 'Close')).toBeVisible();
}

// ---------- the party on the cards ----------

async function expectCollapsed(card, { size, counter: count }) {
  await expect(sizeLabel(card)).toHaveText(size);
  await expect(partyToggle(card)).toHaveAttribute('aria-expanded', 'false');
  await expect(partyToggle(card)).toHaveText(new RegExp(`^Show party members\\s*${esc(count)}$`));
  await expect(card.getByText('Party contact', { exact: true })).toHaveCount(0);
}
async function expectExpanded(card, { size, counter: count, contact, you = true, members, note: text = null }) {
  await expect(sizeLabel(card)).toHaveText(size);
  await expect(partyToggle(card)).toHaveAttribute('aria-expanded', 'true');
  await expect(partyToggle(card)).toHaveText(new RegExp(`^Hide party members\\s*${esc(count)}$`));
  await expectContact(card, contact, you);
  await expectMembers(card, members);
  if (text) await expect(partyNotes(card)).toHaveText(text);
  else await expect(partyNotes(card)).toHaveCount(0);
  await expect(memberControls(card)).toHaveCount(0);
}
async function expandParty(card, party) {
  await expectCollapsed(card, party);
  await partyToggle(card).click();
  await expectExpanded(card, party);
}
async function collapseParty(card, party) {
  await partyToggle(card).click();
  await expectCollapsed(card, party);
}

// ---------- Scenarios 1 to 10: registration ----------

for (const layout of ['desktop', 'phone']) {
  test.describe(layout, () => {
    if (layout === 'phone') test.use({ viewport: PHONE });

    test('S1 — a hike registered without party information', async ({ page, request, scenario: f }) => {
      const owner = await createUser(f, { phone: '+39 345 678 9012' });
      const h = newHike(f, 'No party');
      const writes = observeWrites(page);
      await login(page, owner);
      await loadMyHikes(page);
      expect(await mailbox(request, owner)).toEqual([]);

      const d = await openRegistration(page);
      await expect(d.getByText(FORM_SUBTITLE, { exact: true })).toBeVisible();
      await expect(button(d, 'Close')).toBeVisible();
      await expect(button(d, 'Review hike')).toBeVisible();
      await expect(button(d, 'Register hike')).toHaveCount(0);
      await fillForm(page, d, h);
      const r = await reviewHike(page, d);

      await expectSummary(r, h, { registering: true });
      await expectDraft(r, { contact: owner, partySize: null, members: [] });
      await expect(r.getByText(NO_DETAILS, { exact: true })).toBeVisible();
      await expect(addMember(r)).toBeEnabled();
      await expectFooterNote(page, r, NOT_SAVED_YET);
      await expect(button(r, 'Back')).toBeVisible();
      await expect(button(r, 'Register hike')).toBeVisible();
      expect(writes).toEqual([]);

      const saved = await registerFromReview(page, r, owner);
      expect(writes).toEqual([{ method: 'POST', path: HIKES_API, body: registration(h, null, []) }]);
      expect(saved).toMatchObject({ destination: h.destination, partySize: null, partyMembers: [] });

      const party = { size: 'At least 1 person', counter: '1 identified', contact: owner, members: [], note: UNKNOWN_TOTAL };
      const card = hikeCard(page, h);
      await expandParty(card, party);

      await loadMyHikes(page, 'reload');
      await expandParty(hikeCard(page, h), party);
      expect(await savedParty(saved.id)).toEqual({ partySize: null, members: [] });

      expectPartyRow(await registrationMail(request, owner, h.destination), 'Not specified');
    });

    test('S3 — a known total with partial details', async ({ page, request, scenario: f }) => {
      const owner = await createUser(f);
      const h = newHike(f, 'Partial party');
      const writes = observeWrites(page);
      await login(page, owner);
      await loadMyHikes(page);
      expect(await mailbox(request, owner)).toEqual([]);

      const r = await reachReview(page, h);
      await specifyNumber(r, 4);
      await specifyMember(r, SARA);
      await expectEmptyForm(r);
      await expectDraft(r, { contact: owner, partySize: 4, members: [SARA] });

      await specifyMember(r, MARCO, { typed: { ...MARCO, firstName: '  Marco ' }, confirm: 'enter' });
      await expectEmptyForm(r);
      await expectDraft(r, { contact: owner, partySize: 4, members: [SARA, MARCO] });
      await expect(stepper(r)).toHaveAttribute('aria-valuemin', '3');

      await button(r, 'Discard details').click();
      await expectFormClosed(r);
      const saved = await registerFromReview(page, r, owner);
      expect(writes).toEqual([{ method: 'POST', path: HIKES_API, body: registration(h, 4, [SARA, MARCO]) }]);
      expect(saved).toMatchObject({ partySize: 4, partyMembers: [SARA, MARCO] });

      const party = {
        size: '4 people', counter: '3 of 4', contact: owner, members: [SARA, MARCO],
        note: '1 additional member — details not provided.',
      };
      await expandParty(hikeCard(page, h), party);
      await loadMyHikes(page, 'reload');
      await expandParty(hikeCard(page, h), party);
      expect(await savedParty(saved.id)).toEqual({ partySize: 4, members: positioned([SARA, MARCO]) });

      expectPartyRow(await registrationMail(request, owner, h.destination), '4 people', companionTexts([SARA, MARCO]));
    });

    test('S7 — member details are validated before they are added', async ({ page, scenario: f }) => {
      const owner = await createUser(f);
      const writes = observeWrites(page);
      await login(page, owner);
      await loadMyHikes(page);
      const h = newHike(f, 'Validation');
      const r = await reachReview(page, h);
      const first = field(r, 'First name');
      const last = field(r, 'Last name');
      const phone = field(r, 'Phone (optional)');

      await addMember(r).click();
      await button(r, 'Specify details').click();
      await expect(first).toHaveAttribute('aria-invalid', 'true');
      await expect(first).toHaveAccessibleDescription('Enter the first name.');
      await expect(last).toHaveAttribute('aria-invalid', 'true');
      await expect(last).toHaveAccessibleDescription('Enter the last name.');
      await expect(r.getByText('Enter the first name.', { exact: true })).toBeVisible();
      await expect(r.getByText('Enter the last name.', { exact: true })).toBeVisible();
      await expect(first).toBeFocused();
      await expectMembers(r, []);
      await expect(counter(r)).toHaveText('1 identified');

      await first.fill('   ');
      await last.fill('Verdi');
      await button(r, 'Specify details').click();
      await expect(first).toHaveAccessibleDescription('Enter the first name.');
      await expect(last).not.toHaveAttribute('aria-invalid', 'true');
      await expect(r.getByText('Enter the last name.', { exact: true })).toHaveCount(0);
      await expect(first).toBeFocused();
      await expectMembers(r, []);

      await first.fill('Sara');
      await phone.fill('abc');
      await button(r, 'Specify details').click();
      await expect(phone).toHaveAttribute('aria-invalid', 'true');
      await expect(phone).toHaveAccessibleDescription('Enter a valid phone number.');
      await expect(r.getByText('Enter the first name.', { exact: true })).toHaveCount(0);
      await expectMembers(r, []);

      await phone.fill(SARA.phone);
      await button(r, 'Specify details').click();
      await expectMembers(r, [SARA]);
      await expect(counter(r)).toHaveText('2 identified');
      await expectEmptyForm(r);
      await expect(r.getByText(/^Enter (?:the first name|the last name|a valid phone number)\.$/)).toHaveCount(0);

      // The hiker's own name, in other case and spacing, is refused: the contact is not counted twice (#296).
      await first.fill(` ${owner.firstName.toUpperCase()} `);
      await last.fill(owner.lastName.toLowerCase().replace(' ', '  '));
      await button(r, 'Specify details').click();
      await expect(first).toHaveAttribute('aria-invalid', 'true');
      await expect(first).toHaveAccessibleDescription(IS_CONTACT);
      await expect(r.getByText(IS_CONTACT, { exact: true })).toBeVisible();
      await expect(first).toBeFocused();
      await expectMembers(r, [SARA]);
      await expect(counter(r)).toHaveText('2 identified');
      expect(writes).toEqual([]);

      // The API refuses it too, and saves no hike.
      const self = { firstName: owner.firstName, lastName: owner.lastName, phone: null };
      const refused = await page.request.post(HIKES_API, { data: registration(h, null, [SARA, self]) });
      expect(refused.status(), await refused.text()).toBe(400);
      expect(await hikesOf(owner)).toEqual([]);
    });
  });
}

test('S2 — a solo hike', async ({ page, request, scenario: f }) => {
  const owner = await createUser(f);
  const h = newHike(f, 'Solo');
  const writes = observeWrites(page);
  await login(page, owner);
  await loadMyHikes(page);
  expect(await mailbox(request, owner)).toEqual([]);

  const r = await reachReview(page, h);
  await specifyNumber(r);
  await expectDraft(r, { contact: owner, partySize: 1, members: [] });
  await expect(button(r, 'One fewer')).toBeDisabled();
  await expect(addMember(r)).toBeDisabled();
  await expect(r.getByText(EVERYONE, { exact: true })).toHaveCount(0);

  const saved = await registerFromReview(page, r, owner);
  expect(writes).toEqual([{ method: 'POST', path: HIKES_API, body: registration(h, 1, []) }]);
  expect(saved).toMatchObject({ partySize: 1, partyMembers: [] });
  await expandParty(hikeCard(page, h), { size: '1 person', counter: '1 of 1', contact: owner, members: [] });
  expect(await savedParty(saved.id)).toEqual({ partySize: 1, members: [] });

  expectPartyRow(await registrationMail(request, owner, h.destination), '1 person');
});

test('S4 — known companions with an unknown total', async ({ page, request, scenario: f }) => {
  const owner = await createUser(f);
  const h = newHike(f, 'Unknown total');
  const writes = observeWrites(page);
  await login(page, owner);
  await loadMyHikes(page);
  expect(await mailbox(request, owner)).toEqual([]);

  const r = await reachReview(page, h);
  await specifyMember(r, ANNA);
  await expectDraft(r, { contact: owner, partySize: null, members: [ANNA] });
  await specifyMember(r, BRUNO);
  await expectDraft(r, { contact: owner, partySize: null, members: [ANNA, BRUNO] });
  // An unknown total sets no limit: the form opens again for a third companion.
  await expectEmptyForm(r);

  // The open form is untouched, so it does not block the registration.
  const saved = await registerFromReview(page, r, owner);
  expect(writes).toEqual([{ method: 'POST', path: HIKES_API, body: registration(h, null, [ANNA, BRUNO]) }]);
  await expandParty(hikeCard(page, h), {
    size: 'At least 3 people', counter: '3 identified', contact: owner, members: [ANNA, BRUNO], note: UNKNOWN_TOTAL,
  });
  await expect(hikeCard(page, h).getByText(/additional members? — details not provided/)).toHaveCount(0);
  expect(await savedParty(saved.id)).toEqual({ partySize: null, members: positioned([ANNA, BRUNO]) });

  expectPartyRow(await registrationMail(request, owner, h.destination), 'Not specified', companionTexts([ANNA, BRUNO]));
});

test('S5 — the total and the details stay consistent in the draft', async ({ page, scenario: f }) => {
  const owner = await createUser(f);
  const h = newHike(f, 'Consistent');
  const writes = observeWrites(page);
  await login(page, owner);
  await loadMyHikes(page);
  const r = await reachReview(page, h);

  await specifyNumber(r, 3);
  await specifyMember(r, ANNA);
  await specifyMember(r, BRUNO);
  await expectDraft(r, { contact: owner, partySize: 3, members: [ANNA, BRUNO] });
  await expect(addMember(r)).toBeDisabled();
  await expect(r.getByText(EVERYONE, { exact: true })).toBeVisible();
  await expect(field(r, 'First name')).toHaveCount(0);

  // The total cannot go below the identified people, and no companion is removed for it.
  await expect(button(r, 'One fewer')).toBeDisabled();
  await stepper(r).fill('2');
  await expect(stepper(r)).toHaveAttribute('aria-invalid', 'true');
  await stepper(r).blur();
  await expect(stepper(r)).toHaveValue('3');
  await expect(stepper(r)).not.toHaveAttribute('aria-invalid', 'true');
  await expectDraft(r, { contact: owner, partySize: 3, members: [ANNA, BRUNO] });

  // Above the limit the field says so, and is never capped without a word (#294).
  const limit = r.getByText(AT_MOST, { exact: true });
  await expect(limit).toHaveCount(0);
  await stepper(r).fill('150');
  await expect(stepper(r)).toHaveAttribute('aria-invalid', 'true');
  await expect(limit).toBeVisible();
  await stepper(r).blur();
  await expect(stepper(r)).toHaveValue('100');
  await expect(stepper(r)).not.toHaveAttribute('aria-invalid', 'true');
  await expect(limit).toBeVisible();
  await expect(button(r, 'One more')).toBeDisabled();
  await button(r, 'One fewer').click();
  await expect(stepper(r)).toHaveValue('99');
  await expect(limit).toHaveCount(0);
  await stepper(r).fill('3');
  await stepper(r).blur();
  await expectDraft(r, { contact: owner, partySize: 3, members: [ANNA, BRUNO] });

  await button(r, 'One more').click();
  await expect(stepper(r)).toHaveValue('4');
  await expect(addMember(r)).toBeEnabled();
  await button(r, 'One fewer').click();
  await expect(stepper(r)).toHaveValue('3');
  await expect(addMember(r)).toBeDisabled();

  await removeMember(r, ANNA).click();
  await expectDraft(r, { contact: owner, partySize: 3, members: [BRUNO] });
  await expect(addMember(r)).toBeEnabled();

  await button(r, 'Not specified').click();
  await expectDraft(r, { contact: owner, partySize: null, members: [BRUNO] });
  await specifyMember(r, CARLA);
  await expectDraft(r, { contact: owner, partySize: null, members: [BRUNO, CARLA] });
  await button(r, 'Specify number').click();
  await expectDraft(r, { contact: owner, partySize: 3, members: [BRUNO, CARLA] });

  await registerFromReview(page, r, owner);
  expect(writes).toEqual([{ method: 'POST', path: HIKES_API, body: registration(h, 3, [BRUNO, CARLA]) }]);
});

test('S6 — member details can be edited in place', async ({ page, scenario: f }) => {
  const owner = await createUser(f);
  const h = newHike(f, 'Edit in place');
  const writes = observeWrites(page);
  await login(page, owner);
  await loadMyHikes(page);
  const r = await reachReview(page, h);
  for (const member of [ANNA, BRUNO, CARLA]) await specifyMember(r, member);
  await expectDraft(r, { contact: owner, partySize: null, members: [ANNA, BRUNO, CARLA] });

  const edited = { firstName: 'Bruno', lastName: 'Galli', phone: '+39 320 444 5566' };
  await editMember(r, BRUNO).click();
  await expect(heading(r, 'Edit member details')).toBeVisible();
  await expect(field(r, 'First name')).toHaveValue(BRUNO.firstName);
  await expect(field(r, 'Last name')).toHaveValue(BRUNO.lastName);
  await expect(field(r, 'Phone (optional)')).toHaveValue('');
  await field(r, 'Last name').fill(edited.lastName);
  await field(r, 'Phone (optional)').fill(edited.phone);
  await button(r, 'Update details').click();
  await expectDraft(r, { contact: owner, partySize: null, members: [ANNA, edited, CARLA] });
  await expect(counter(r)).toHaveText('4 identified');
  await expectFormClosed(r);

  await editMember(r, CARLA).click();
  await expect(heading(r, 'Edit member details')).toBeVisible();
  await field(r, 'First name').fill('Caterina');
  await button(r, 'Cancel editing').click();
  await expectFormClosed(r);
  await expectDraft(r, { contact: owner, partySize: null, members: [ANNA, edited, CARLA] });

  await registerFromReview(page, r, owner);
  expect(writes).toEqual([{ method: 'POST', path: HIKES_API, body: registration(h, null, [ANNA, edited, CARLA]) }]);
});

// ---------- Scenario 8: an unfinished member form ----------

// Each action is refused with the red note; the typed name, the companion and the total stay as they were.
async function expectRefused(r, { pressed, member }) {
  await expect(r.getByRole('alert')).toHaveText(UNFINISHED);
  await expect(r).toBeVisible();
  await expect(formOpen(r)).toBeVisible();
  await expect(field(r, 'First name')).toHaveValue('Draft');
  await expect(button(r, pressed)).toHaveAttribute('aria-pressed', 'true');
  await expectMembers(r, [member]);
}

test('S8 — an unfinished member form is never lost silently (registration)', async ({ page, scenario: f }) => {
  const owner = await createUser(f);
  const h = newHike(f, 'Unfinished');
  const writes = observeWrites(page);
  await login(page, owner);
  await loadMyHikes(page);
  const r = await reachReview(page, h);
  await specifyMember(r, ANNA);
  await expectEmptyForm(r);
  await field(r, 'First name').fill('Draft');

  await button(r, 'Register hike').click();
  await expectRefused(r, { pressed: 'Not specified', member: ANNA });
  await button(r, 'Back').click();
  await expectRefused(r, { pressed: 'Not specified', member: ANNA });
  await expect(registerDialog(page)).toHaveCount(0);
  await button(r, 'Specify number').click();
  await expectRefused(r, { pressed: 'Not specified', member: ANNA });
  await editMember(r, ANNA).click();
  await expectRefused(r, { pressed: 'Not specified', member: ANNA });
  await expect(heading(r, 'Edit member details')).toHaveCount(0);
  await removeMember(r, ANNA).click();
  await expectRefused(r, { pressed: 'Not specified', member: ANNA });
  expect(writes).toEqual([]);

  await button(r, 'Discard details').click();
  await expect(r.getByRole('alert')).toHaveCount(0);
  await registerFromReview(page, r, owner);
  expect(writes).toEqual([{ method: 'POST', path: HIKES_API, body: registration(h, null, [ANNA]) }]);
});

test('S8 — an unfinished member form is never lost silently (edit)', async ({ page, scenario: f }) => {
  const owner = await createUser(f);
  const h = await planned(f, owner, { partySize: 3, members: [ANNA] });
  const writes = observeWrites(page);
  await login(page, owner);
  await loadMyHikes(page);

  await button(footer(hikeCard(page, h)), 'Edit').click();
  let r = reviewDialog(page);
  await expect(r).toBeVisible();
  await addMember(r).click();
  await field(r, 'First name').fill('Draft');
  await button(r, 'Save changes').click();
  await expectRefused(r, { pressed: 'Specify number', member: ANNA });
  await button(r, 'Not specified').click();
  await expectRefused(r, { pressed: 'Specify number', member: ANNA });
  await editMember(r, ANNA).click();
  await expectRefused(r, { pressed: 'Specify number', member: ANNA });
  await removeMember(r, ANNA).click();
  await expectRefused(r, { pressed: 'Specify number', member: ANNA });
  expect(writes).toEqual([]);

  // Cancel discards the draft, open form included, without a request.
  await button(r, 'Cancel').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(writes).toEqual([]);

  await button(footer(hikeCard(page, h)), 'Edit').click();
  r = reviewDialog(page);
  await expectDraft(r, { contact: owner, partySize: 3, members: [ANNA] });
  await button(r, 'One more').click();
  await addMember(r).click();
  await field(r, 'First name').fill('Draft');
  await button(r, 'Discard details').click();
  await expect(r.getByRole('alert')).toHaveCount(0);
  const [response] = await Promise.all([responseFor(page, partyPath(h.id), 'PUT'), button(r, 'Save changes').click()]);
  await json(response);
  expect(writes).toEqual([{ method: 'PUT', path: partyPath(h.id), body: { partySize: 4, partyMembers: [ANNA] } }]);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await savedParty(h.id)).toEqual({ partySize: 4, members: positioned([ANNA]) });
});

test('S9 — Back keeps the draft and Close discards it', async ({ page, request, scenario: f }) => {
  const owner = await createUser(f);
  const h = newHike(f, 'Draft kept');
  const writes = observeWrites(page);
  await login(page, owner);
  await loadMyHikes(page);
  expect(await mailbox(request, owner)).toEqual([]);

  let r = await reachReview(page, h);
  await specifyNumber(r, 3);
  await specifyMember(r, ANNA);
  await expectDraft(r, { contact: owner, partySize: 3, members: [ANNA] });

  await button(r, 'Back').click();
  let d = registerDialog(page);
  await expect(d).toBeVisible();
  await expect(reviewDialog(page)).toHaveCount(0);
  await expectForm(d, h);
  expect(writes).toEqual([]);

  const changed = { ...h, destination: `Changed ${h.destination}` };
  f.destinations.push(changed.destination);
  await field(d, 'Hike destination').fill(changed.destination);
  r = await reviewHike(page, d);
  await expectSummary(r, changed, { registering: true });
  await expectDraft(r, { contact: owner, partySize: 3, members: [ANNA] });

  // Esc in the review works like Back.
  await page.keyboard.press('Escape');
  d = registerDialog(page);
  await expect(d).toBeVisible();
  await expect(reviewDialog(page)).toHaveCount(0);
  await expectForm(d, changed);
  await button(d, 'Close').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(writes).toEqual([]);
  expect(await hikesOf(owner)).toEqual([]);
  expect(await mailbox(request, owner)).toEqual([]);

  // The form opens empty and its review starts again from Not specified.
  d = await openRegistration(page);
  await expect(field(d, 'Hike destination')).toHaveValue('');
  await expect(field(d, 'Route')).toHaveValue('');
  await expect(d.getByLabel('Departure, day', { exact: true })).toHaveValue('');
  await fillForm(page, d, h);
  r = await reviewHike(page, d);
  await expectDraft(r, { contact: owner, partySize: null, members: [] });
  await button(r, 'Back').click();
  await button(registerDialog(page), 'Close').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(writes).toEqual([]);
});

for (const variant of ['server error', 'network error', 'overlap', 'pending']) {
  test(`S10 — a refused or failed registration keeps the review and its draft (${variant})`, async ({ page, request, scenario: f }) => {
    const owner = await createUser(f);
    const other = variant === 'overlap'
      ? await seed(f, owner, { label: 'Booked', departure: at(f.day, '09:00'), back: at(f.day, '13:00') })
      : null;
    const h = newHike(f, 'Retry', variant === 'overlap' ? { departureAt: `${f.day}T10:00`, returnAt: `${f.day}T12:00` } : {});
    const writes = observeWrites(page);
    await login(page, owner);
    await loadMyHikes(page);
    expect(await mailbox(request, owner)).toEqual([]);

    // Only the first POST /api/hikes is failed or held; every other request reaches the real backend.
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    let handled = 0;
    if (variant !== 'overlap') {
      await page.route('**/api/hikes', async (route) => {
        if (route.request().method() !== 'POST' || handled++ > 0) return route.fallback();
        if (variant === 'network error') return route.abort('failed');
        if (variant === 'server error') {
          return route.fulfill({
            status: 500, contentType: 'application/json',
            body: JSON.stringify({ error: 'InternalServerError', message: 'Unexpected error' }),
          });
        }
        await gate;
        return route.continue();
      });
    }

    let r = await reachReview(page, h);
    await specifyNumber(r, 4);
    await specifyMember(r, ANNA);
    await button(r, 'Discard details').click();
    const draft = { contact: owner, partySize: 4, members: [ANNA] };
    await expectDraft(r, draft);

    if (variant === 'pending') {
      const answer = responseFor(page, HIKES_API, 'POST');
      const refreshed = listResponse(page);
      refreshed.catch(() => {});
      try {
        const box = await button(r, 'Register hike').boundingBox();
        expect(box).not.toBeNull();
        // A physical double click never waits for the button to become enabled again.
        await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2, { delay: 50 });
        await expect(button(r, 'Registering…')).toBeDisabled();
        await expect(button(r, 'Back')).toBeDisabled();
        for (const control of [button(r, 'Not specified'), button(r, 'Specify number'), stepper(r), button(r, 'One more'),
          button(r, 'One fewer'), editMember(r, ANNA), removeMember(r, ANNA), addMember(r)]) {
          await expect(control).toBeDisabled();
        }
        await page.keyboard.press('Escape');
        await expect(r).toBeVisible();
        await expect(registerDialog(page)).toHaveCount(0);
        expect(writes).toHaveLength(1);
        expect(await hikesOf(owner)).toEqual([]);
      } finally {
        release();
      }
      const saved = await json(await answer, 201);
      await json(await refreshed);
      expect(writes).toEqual([{ method: 'POST', path: HIKES_API, body: registration(h, 4, [ANNA]) }]);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(note(page, 'is registered.')).toHaveText(REGISTERED(h.destination, owner.email));
      await expandParty(hikeCard(page, h), {
        size: '4 people', counter: '2 of 4', contact: owner, members: [ANNA], note: '2 additional members — details not provided.',
      });
      expect(await savedParty(saved.id)).toEqual({ partySize: 4, members: positioned([ANNA]) });
      expectPartyRow(await registrationMail(request, owner, h.destination), '4 people', companionTexts([ANNA]));
      return;
    }

    if (variant === 'overlap') {
      const [refused] = await Promise.all([responseFor(page, HIKES_API, 'POST'), button(r, 'Register hike').click()]);
      expect(await json(refused, 409)).toMatchObject({ code: 'HIKE_OVERLAP', details: { hike: { destination: other.destination } } });
      await expect(r.getByRole('alert')).toHaveText(
        `These times overlap your hike to ${other.destination} (${dayText(f.day)}, 09:00 – 13:00). Choose other times. ${NOT_SAVED}`);
    } else {
      await button(r, 'Register hike').click();
      await expect(r.getByRole('alert')).toHaveText(GENERIC);
    }
    await expect(r).toBeVisible();
    await expectFooterNote(page, r, NOT_SAVED);
    await expectDraft(r, draft);
    expect(writes).toHaveLength(1);
    expect((await hikesOf(owner)).map(({ id }) => id)).toEqual(other ? [other.id] : []);
    expect(await mailbox(request, owner)).toEqual([]);

    let registered = h;
    if (variant === 'overlap') {
      await button(r, 'Back').click();
      const d = registerDialog(page);
      await expect(d).toBeVisible();
      registered = { ...h, departureAt: `${f.day}T14:00`, returnAt: `${f.day}T16:00` };
      await setTimes(page, d, registered);
      r = await reviewHike(page, d);
      await expectSummary(r, registered, { registering: true });
      await expectDraft(r, draft);
    }
    const saved = await registerFromReview(page, r, owner);
    expect(writes).toHaveLength(2);
    expect(writes[1]).toEqual({ method: 'POST', path: HIKES_API, body: registration(registered, 4, [ANNA]) });
    expect(await savedParty(saved.id)).toEqual({ partySize: 4, members: positioned([ANNA]) });
    expect((await hikesOf(owner)).filter(({ destination }) => destination === h.destination)).toHaveLength(1);
    expectPartyRow(await registrationMail(request, owner, h.destination), '4 people', companionTexts([ANNA]));
  });
}

// ---------- Scenarios 11 to 17: My hikes and the party edit ----------

for (const layout of ['desktop', 'phone']) {
  test.describe(layout, () => {
    const phone = layout === 'phone';
    if (phone) test.use({ viewport: PHONE });

    test('S11 — My hikes shows the party of every hike, read-only except before departure', async ({ page, scenario: f }) => {
      const owner = await createUser(f);
      const now = Date.now();
      // The six cases of the definition, across the four statuses. The hikes in progress do not overlap: the
      // solo one is late, but less than two hours, so MH-24 raises nothing.
      const solo = await seed(f, owner, { label: 'Solo', departure: now - 6 * HOUR, back: now - 90 * MINUTE, partySize: 1 });
      const unknownTwo = await seed(f, owner, {
        label: 'Unknown two', departure: now - HOUR, back: now + 3 * HOUR, members: [ANNA, BRUNO],
      });
      const unknownNone = await planned(f, owner, { label: 'Unknown none', passagePoints: ['Colle Basso', 'Pian dei Fiori'] });
      const fourTwo = await seed(f, owner, {
        label: 'Four two', departure: now + 2 * DAY, back: now + 2 * DAY + 4 * HOUR, partySize: 4, members: [CARLA, DARIO],
      });
      const fourNone = await seed(f, owner, {
        label: 'Four none', departure: now - 2 * DAY, back: now - 2 * DAY + 4 * HOUR, finished: now - 2 * DAY + 3 * HOUR, partySize: 4,
      });
      const fourThree = await seed(f, owner, {
        label: 'Four three', departure: now - 5 * DAY, back: now - 5 * DAY + 4 * HOUR, finished: now - 6 * DAY,
        partySize: 4, members: [ELENA, SARA, MARCO],
      });
      const cases = [
        [solo, 'In progress', { size: '1 person', counter: '1 of 1', members: [] }],
        [unknownTwo, 'In progress', { size: 'At least 3 people', counter: '3 identified', members: [ANNA, BRUNO], note: UNKNOWN_TOTAL }],
        [unknownNone, 'Planned', { size: 'At least 1 person', counter: '1 identified', members: [], note: UNKNOWN_TOTAL }],
        [fourTwo, 'Planned', {
          size: '4 people', counter: '3 of 4', members: [CARLA, DARIO], note: '1 additional member — details not provided.',
        }],
        [fourNone, 'Finished', { size: '4 people', counter: '1 of 4', members: [], note: '3 additional members — details not provided.' }],
        [fourThree, 'Finished', { size: '4 people', counter: '4 of 4', members: [ELENA, SARA, MARCO] }],
      ];
      const party = (p) => ({ contact: owner, ...p });

      await login(page, owner);
      await loadMyHikes(page);
      await expect(goodToKnow(page).getByText(
        'You can register your hike without specifying the party size or providing details for every party member.', { exact: true },
      )).toBeVisible();
      await expect(goodToKnow(page).getByText('You can update your party details until the hike starts.', { exact: true })).toBeVisible();

      for (const name of ['In progress', 'Planned', 'Finished']) {
        await tab(page, name).click();
        await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true');
        const shown = cases.filter(([, group]) => group === name);
        await expect(myList(page).locator(':scope > li')).toHaveCount(shown.length);
        for (const [h, , p] of shown) await expectCollapsed(hikeCard(page, h), p);
        // Expanding one card leaves the others collapsed.
        for (const [h, , p] of shown) {
          await expandParty(hikeCard(page, h), party(p));
          for (const [o, , q] of shown) if (o !== h) await expectCollapsed(hikeCard(page, o), q);
          await collapseParty(hikeCard(page, h), p);
        }
        for (const [h] of shown) {
          const card = hikeCard(page, h);
          const actions = card.getByRole('button', { name: /^(?:Edit|Cancel hike|End hike)$/ });
          if (name === 'Planned') {
            await expect(footer(card)).toContainText('Not leaving? Cancel the hike.');
            await expect(actions).toHaveText(['Edit', 'Cancel hike']);
          } else if (name === 'In progress') {
            await expect(actions).toHaveText(['End hike']);
          } else {
            await expect(actions).toHaveCount(0);
          }
        }
      }

      // The party and the passage points open and close independently.
      await tab(page, 'Planned').click();
      const card = hikeCard(page, unknownNone);
      const passages = button(card, 'Show 2 passage points');
      const passageList = card.getByRole('list', { name: 'Passage points', exact: true });
      await passages.click();
      await expect(passageList.getByRole('listitem')).toHaveText(unknownNone.passagePoints);
      await expectCollapsed(card, cases[2][2]);
      await partyToggle(card).click();
      await expectExpanded(card, party(cases[2][2]));
      await expect(passageList).toBeVisible();
      await button(card, 'Hide 2 passage points').click();
      await expect(passageList).toBeHidden();
      await expectExpanded(card, party(cases[2][2]));
      await collapseParty(card, cases[2][2]);

      if (phone) {
        // The footer text and the buttons are stacked and fit the width of the card.
        const plannedCard = hikeCard(page, fourTwo);
        const cardBox = await plannedCard.boundingBox();
        const textBox = await footer(plannedCard).getByText('Not leaving? Cancel the hike.').boundingBox();
        const editBox = await button(footer(plannedCard), 'Edit').boundingBox();
        const cancelBox = await button(footer(plannedCard), 'Cancel hike').boundingBox();
        expect(textBox.y + textBox.height).toBeLessThanOrEqual(Math.min(editBox.y, cancelBox.y) + 1);
        expect(editBox.y + editBox.height).toBeLessThanOrEqual(cancelBox.y + 1);
        for (const box of [textBox, editBox, cancelBox]) {
          expect(box.x).toBeGreaterThanOrEqual(cardBox.x - 1);
          expect(box.x + box.width).toBeLessThanOrEqual(cardBox.x + cardBox.width + 1);
        }
        expect(cardBox.x + cardBox.width).toBeLessThanOrEqual(PHONE.width);
      }
    });

    for (const variant of ['known total', 'not specified']) {
      test(`S12 — the party of a planned hike is updated before departure (${variant})`, async ({ page, request, scenario: f }) => {
        const owner = await createUser(f);
        const known = variant === 'known total';
        const h = await planned(f, owner, known ? { partySize: 4, members: [ANNA, BRUNO], passagePoints: ['Colle Basso'] } : {});
        const before = await hikeRow(h.id);
        const writes = observeWrites(page);
        await login(page, owner);
        await loadMyHikes(page);
        expect(await mailbox(request, owner)).toEqual([]);

        const card = hikeCard(page, h);
        await expect(button(footer(card), 'Edit')).toBeVisible();
        await expect(button(footer(card), 'Cancel hike')).toBeVisible();
        await button(footer(card), 'Edit').click();
        const r = reviewDialog(page);
        await expect(r).toBeVisible();
        await expect(r.getByText(EDIT_SUBTITLE, { exact: true })).toBeVisible();
        await expectSummary(r, h, { registering: false });
        await expect(r.getByRole('textbox')).toHaveCount(0);
        await expectFooterNote(page, r, NOT_SAVED_YET);
        await expect(button(r, 'Cancel')).toBeVisible();
        await expect(button(r, 'Save changes')).toBeVisible();
        // Nothing to save until the draft differs from the saved party (#295).
        await expect(button(r, 'Save changes')).toBeDisabled();

        let members;
        let partySize;
        if (known) {
          await expectDraft(r, { contact: owner, partySize: 4, members: [ANNA, BRUNO] });
          const edited = { ...BRUNO, lastName: 'Galli', phone: '+39 320 444 5566' };
          await setTotal(r, 5);
          await editMember(r, BRUNO).click();
          await field(r, 'Last name').fill(edited.lastName);
          await field(r, 'Phone (optional)').fill(edited.phone);
          await button(r, 'Update details').click();
          await removeMember(r, ANNA).click();
          await specifyMember(r, CARLA);
          partySize = 5;
          members = [edited, CARLA];
        } else {
          await expectDraft(r, { contact: owner, partySize: null, members: [] });
          await expect(r.getByText(NO_DETAILS, { exact: true })).toBeVisible();
          await specifyNumber(r, 3);
          await specifyMember(r, CARLA);
          partySize = 3;
          members = [CARLA];
        }
        await expectDraft(r, { contact: owner, partySize, members });
        await expect(button(r, 'Save changes')).toBeEnabled();

        const refreshed = listResponse(page);
        refreshed.catch(() => {});
        const [response] = await Promise.all([responseFor(page, partyPath(h.id), 'PUT'), button(r, 'Save changes').click()]);
        expect(await json(response)).toMatchObject({ id: h.id, partySize, partyMembers: members, status: 'PLANNED' });
        await json(await refreshed);
        expect(writes).toEqual([{ method: 'PUT', path: partyPath(h.id), body: { partySize, partyMembers: members } }]);

        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(note(page, UPDATED(h.destination))).toBeVisible();
        const party = known
          ? { size: '5 people', counter: '3 of 5', contact: owner, members, note: '2 additional members — details not provided.' }
          : { size: '3 people', counter: '2 of 3', contact: owner, members, note: '1 additional member — details not provided.' };
        await expectExpanded(card, party);

        await loadMyHikes(page, 'reload');
        await expect(note(page, 'have been updated.')).toHaveCount(0);
        await expandParty(hikeCard(page, h), party);
        expect(await savedParty(h.id)).toEqual({ partySize, members: positioned(members) });
        expect(await hikeRow(h.id)).toEqual(before);
        // A party update sends no email. Only mail sent by now is covered.
        expect(await mailbox(request, owner)).toEqual([]);
      });
    }
  });
}

test('S13 — cancelling a party edit changes nothing', async ({ page, scenario: f }) => {
  const owner = await createUser(f);
  const h = await planned(f, owner, { partySize: 3, members: [ANNA] });
  const saved = { contact: owner, partySize: 3, members: [ANNA] };
  const writes = observeWrites(page);
  await login(page, owner);
  await loadMyHikes(page);
  const card = hikeCard(page, h);

  for (const close of ['Cancel', 'Escape']) {
    await button(footer(card), 'Edit').click();
    const r = reviewDialog(page);
    await expectDraft(r, saved);
    await setTotal(r, 4);
    await editMember(r, ANNA).click();
    await field(r, 'Last name').fill('Changed');
    await button(r, 'Update details').click();
    await expectDraft(r, { contact: owner, partySize: 4, members: [{ ...ANNA, lastName: 'Changed' }] });
    if (close === 'Cancel') await button(r, 'Cancel').click();
    else await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(writes).toEqual([]);
    await expect(page.getByRole('status').filter({ hasText: 'have been updated.' })).toHaveCount(0);
    await expandParty(card, {
      size: '3 people', counter: '2 of 3', contact: owner, members: [ANNA], note: '1 additional member — details not provided.',
    });
    await collapseParty(card, { size: '3 people', counter: '2 of 3' });
    expect(await savedParty(h.id)).toEqual({ partySize: 3, members: positioned([ANNA]) });
  }

  // The dialog opens again with the saved party, not with the discarded draft.
  await button(footer(card), 'Edit').click();
  const r = reviewDialog(page);
  await expectDraft(r, saved);

  // Save changes is enabled only while the draft differs from the saved party, or member details are being
  // entered (#295): a change undone leaves nothing to save.
  const save = button(r, 'Save changes');
  await expect(save).toBeDisabled();
  await setTotal(r, 4);
  await expect(save).toBeEnabled();
  await setTotal(r, 3);
  await expect(save).toBeDisabled();
  await addMember(r).click();
  await field(r, 'First name').fill('Draft');
  await expect(save).toBeEnabled();
  await button(r, 'Discard details').click();
  await expect(save).toBeDisabled();
  await button(r, 'Cancel').click();
  expect(writes).toEqual([]);

  // The API refuses the hiker among the members and keeps the saved party (#296).
  const self = { firstName: owner.firstName, lastName: owner.lastName, phone: null };
  const refused = await page.request.put(partyPath(h.id), { data: { partySize: 3, partyMembers: [ANNA, self] } });
  expect(refused.status(), await refused.text()).toBe(400);
  expect(await savedParty(h.id)).toEqual({ partySize: 3, members: positioned([ANNA]) });
});

for (const variant of ['server error', 'network error', 'pending']) {
  test(`S14 — a failed party update keeps the draft and can be retried (${variant})`, async ({ page, request, scenario: f }) => {
    const owner = await createUser(f);
    const h = await planned(f, owner, { partySize: 3, members: [ANNA] });
    const writes = observeWrites(page);
    await login(page, owner);
    await loadMyHikes(page);

    // Only the first PUT of the party is failed or held; every other request reaches the real backend.
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    let handled = 0;
    await page.route(`**${partyPath(h.id)}`, async (route) => {
      if (handled++ > 0) return route.fallback();
      if (variant === 'network error') return route.abort('failed');
      if (variant === 'server error') {
        return route.fulfill({
          status: 500, contentType: 'application/json',
          body: JSON.stringify({ error: 'InternalServerError', message: 'Unexpected error' }),
        });
      }
      await gate;
      return route.continue();
    });

    await button(footer(hikeCard(page, h)), 'Edit').click();
    const r = reviewDialog(page);
    await setTotal(r, 4);
    await specifyMember(r, BRUNO);
    const draft = { contact: owner, partySize: 4, members: [ANNA, BRUNO] };
    await expectDraft(r, draft);
    const body = { partySize: 4, partyMembers: [ANNA, BRUNO] };

    if (variant === 'pending') {
      const answer = responseFor(page, partyPath(h.id), 'PUT');
      try {
        const box = await button(r, 'Save changes').boundingBox();
        expect(box).not.toBeNull();
        await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2, { delay: 50 });
        await expect(button(r, 'Saving…')).toBeDisabled();
        await expect(button(r, 'Cancel')).toBeDisabled();
        const controls = [button(r, 'Not specified'), stepper(r), button(r, 'One more'), editMember(r, ANNA), removeMember(r, BRUNO)];
        for (const control of controls) await expect(control).toBeDisabled();
        await page.keyboard.press('Escape');
        await expect(r).toBeVisible();
        expect(writes).toHaveLength(1);
        expect(await savedParty(h.id)).toEqual({ partySize: 3, members: positioned([ANNA]) });
      } finally {
        release();
      }
      await json(await answer);
      expect(writes).toEqual([{ method: 'PUT', path: partyPath(h.id), body }]);
    } else {
      await button(r, 'Save changes').click();
      await expect(r.getByRole('alert')).toHaveText(GENERIC);
      await expect(r).toBeVisible();
      await expectFooterNote(page, r, NOT_SAVED);
      await expectDraft(r, draft);
      expect(await savedParty(h.id)).toEqual({ partySize: 3, members: positioned([ANNA]) });

      const [response] = await Promise.all([responseFor(page, partyPath(h.id), 'PUT'), button(r, 'Save changes').click()]);
      await json(response);
      expect(writes).toEqual([
        { method: 'PUT', path: partyPath(h.id), body },
        { method: 'PUT', path: partyPath(h.id), body },
      ]);
    }
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(note(page, UPDATED(h.destination))).toBeVisible();
    await expectExpanded(hikeCard(page, h), {
      size: '4 people', counter: '3 of 4', contact: owner, members: [ANNA, BRUNO], note: '1 additional member — details not provided.',
    });
    expect(await savedParty(h.id)).toEqual({ partySize: 4, members: positioned([ANNA, BRUNO]) });
    expect(await mailbox(request, owner)).toEqual([]);
  });
}

const S15_TITLES = { started: 'starts', finished: 'is finished', removed: 'is removed' };
for (const variant of ['started', 'finished', 'removed']) {
  test(`S15 — the hike ${S15_TITLES[variant]} while its party is being edited`, async ({ page, browser, scenario: f }) => {
    // The fixture hiker has only this hike, so moving its departure cannot overlap another one.
    const owner = await createUser(f);
    const h = await planned(f, owner, { partySize: 3, members: [ANNA] });
    const writes = observeWrites(page);
    await login(page, owner);
    await loadMyHikes(page);

    await button(footer(hikeCard(page, h)), 'Edit').click();
    const r = reviewDialog(page);
    await setTotal(r, 4);
    await specifyMember(r, BRUNO);
    await expectDraft(r, { contact: owner, partySize: 4, members: [ANNA, BRUNO] });

    if (variant === 'started') {
      await sql('UPDATE hike SET departure_at = $2 WHERE id = $1', [h.id, new Date(minuteOf(Date.now()) - HOUR)]);
    } else if (variant === 'finished') {
      const context = await browser.newContext({ baseURL: BASE_URL, timezoneId: ZONE });
      try {
        const other = await context.newPage();
        await login(other, owner);
        await loadMyHikes(other);
        await button(footer(hikeCard(other, h)), 'Cancel hike').click();
        const confirm = dialogNamed(other, 'Cancel this hike?');
        await expect(confirm).toBeVisible();
        const [finished] = await Promise.all([
          responseFor(other, `/api/hikes/${h.id}/finish`, 'POST'), button(confirm, 'Cancel hike').click(),
        ]);
        expect(await json(finished)).toMatchObject({ id: h.id, status: 'CANCELLED' });
      } finally {
        await context.close();
      }
    } else {
      await sql('DELETE FROM hike WHERE id = $1', [h.id]);
    }
    // The browser still shows the hike as planned.
    await expect(hikeCard(page, h)).toBeVisible();

    const refreshed = listResponse(page);
    refreshed.catch(() => {});
    const [response] = await Promise.all([responseFor(page, partyPath(h.id), 'PUT'), button(r, 'Save changes').click()]);
    if (variant === 'removed') {
      expect(response.status()).toBe(404);
    } else {
      const refusal = await json(response, variant === 'started' ? 422 : 409);
      expect(refusal).toMatchObject({
        code: variant === 'started' ? 'HIKE_STARTED' : 'HIKE_ALREADY_FINISHED',
        details: { hike: { id: h.id, partySize: 3, partyMembers: [ANNA] } },
      });
    }
    await json(await refreshed);
    expect(writes).toEqual([{ method: 'PUT', path: partyPath(h.id), body: { partySize: 4, partyMembers: [ANNA, BRUNO] } }]);

    await expect(r).toBeVisible();
    if (variant === 'removed') {
      await expect(r.getByRole('alert')).toHaveText(MISSING);
      await expect(heading(r, 'Review hike')).toHaveCount(0);
      await expect(partyHeading(r)).toHaveCount(0);
      await expect(r.getByText('Party contact', { exact: true })).toHaveCount(0);
      await expect(r.getByRole('button')).toHaveCount(1);
      await expect(button(r, 'Close')).toBeVisible();
      expect(await sql('SELECT hike_id FROM hike_party_member WHERE hike_id = $1', [h.id])).toEqual([]);
    } else {
      await expectReadOnly(r, {
        contact: owner, sizeText: '3 people', members: [ANNA], alert: variant === 'started' ? STARTED : FINISHED,
      });
      expect(await savedParty(h.id)).toEqual({ partySize: 3, members: positioned([ANNA]) });
    }

    await button(r, 'Close').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    if (variant === 'removed') {
      await expect(heading(page, 'No registered hikes')).toBeVisible();
      await expect(hikeCard(page, h)).toHaveCount(0);
    } else {
      // The page stays on its tab: the hike has moved to its new one.
      await expect(page.getByRole('heading', { name: 'No planned hikes.', exact: true })).toBeVisible();
      await tab(page, variant === 'started' ? 'In progress' : 'Finished').click();
      const card = hikeCard(page, h);
      await expect(card.getByText(variant === 'started' ? /^In progress$/i : /^Cancelled$/i)).toBeVisible();
      await expect(button(card, 'Edit')).toHaveCount(0);
      if (variant === 'started') await expect(button(footer(card), 'End hike')).toBeVisible();
      await expectCollapsed(card, { size: '3 people', counter: '2 of 3' });
    }
  });
}

test('S16 — Edit disappears when the departure passes on an open page', async ({ page, scenario: f }) => {
  const owner = await createUser(f);
  // A few minutes after the real time: the server, whose clock the test does not move, still answers Planned.
  const departure = minuteOf(Date.now()) + 10 * MINUTE;
  const h = await seed(f, owner, { label: 'Soon', departure, back: departure + 3 * HOUR, partySize: 2, members: [ANNA] });
  await page.clock.install({ time: new Date() });
  await login(page, owner);
  await loadMyHikes(page);
  const card = hikeCard(page, h);
  await expect(button(footer(card), 'Edit')).toBeVisible();
  await expect(button(footer(card), 'Cancel hike')).toBeVisible();

  const refreshed = listResponse(page);
  await page.clock.fastForward(departure + 30_000 - Date.now());
  const list = await json(await refreshed);
  expect(list.find(({ id }) => id === h.id)).toMatchObject({ status: 'PLANNED' });
  await expect(button(footer(card), 'Edit')).toHaveCount(0);
  await expect(button(footer(card), 'Cancel hike')).toBeVisible();
  await expandParty(card, { size: '2 people', counter: '2 of 2', contact: owner, members: [ANNA] });
});

for (const variant of ['registration', 'edit']) {
  test(`S17 — an expired session returns to the login (${variant})`, async ({ page, request, scenario: f }) => {
    const owner = await createUser(f);
    const edit = variant === 'edit';
    const h = edit ? await planned(f, owner, { partySize: 3, members: [ANNA] }) : newHike(f, 'Expired');
    await login(page, owner);
    await loadMyHikes(page);
    expect(await mailbox(request, owner)).toEqual([]);

    let r;
    if (edit) {
      await button(footer(hikeCard(page, h)), 'Edit').click();
      r = reviewDialog(page);
      await setTotal(r, 4);
      await specifyMember(r, BRUNO);
    } else {
      r = await reachReview(page, h);
      await specifyNumber(r, 2);
      await specifyMember(r, BRUNO);
    }
    await sql('DELETE FROM session WHERE user_id = $1', [owner.id]);

    const path = edit ? partyPath(h.id) : HIKES_API;
    const [response] = await Promise.all([
      responseFor(page, path, edit ? 'PUT' : 'POST'), button(r, edit ? 'Save changes' : 'Register hike').click(),
    ]);
    expect(response.status()).toBe(401);
    const text = await response.text();
    for (const secret of [h.destination, BRUNO.lastName, ANNA.lastName, owner.email]) expect(text).not.toContain(secret);
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('status')).toContainText('Log in to see your hikes.');

    await page.getByLabel('Email', { exact: true }).fill(owner.email);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await Promise.all([listResponse(page), button(page, 'Log in').click()]);
    await expect(page).toHaveURL(/\/hikes$/);
    await expect(heading(page, 'My hikes')).toBeVisible();
    if (edit) {
      await expectCollapsed(hikeCard(page, h), { size: '3 people', counter: '2 of 3' });
      expect(await savedParty(h.id)).toEqual({ partySize: 3, members: positioned([ANNA]) });
    } else {
      await expect(heading(page, 'No registered hikes')).toBeVisible();
      expect(await hikesOf(owner)).toEqual([]);
      expect(await sql('SELECT id FROM hike WHERE destination = $1', [h.destination])).toEqual([]);
    }
    expect(await mailbox(request, owner)).toEqual([]);
  });
}

// ---------- Scenario 18: the staff ----------

for (const layout of ['desktop', 'phone']) {
  test.describe(layout, () => {
    if (layout === 'phone') test.use({ viewport: PHONE });

    for (const [role, third] of [['EMPLOYEE', 'unknown'], ['WARDEN', 'unknown'], ['EMPLOYEE', 'known']]) {
      const title = `S18 — the staff see the party read-only on Active hikes (${role.toLowerCase()}, ${third} total)`;
      test(title, async ({ page, scenario: f }, testInfo) => {
        expect(testInfo.config.workers, 'Use one worker: the count of Active hikes spans every hiker').toBe(1);
        const staff = await createUser(f, { role });
        const withPhone = await createUser(f, { phone: '+39 345 111 2233' });
        const withoutPhone = await createUser(f);
        const another = await createUser(f, { phone: '+39 345 999 8877' });
        const now = Date.now();
        // In progress, not overdue, by expected return: H1, H2, H3.
        const h1 = await seed(f, withPhone, { label: 'H1', departure: now - HOUR, back: now + HOUR, partySize: 1 });
        const h2 = await seed(f, withoutPhone, {
          label: 'H2', departure: now - 2 * HOUR, back: now + 2 * HOUR, partySize: 4, members: [SARA],
        });
        const h3 = await seed(f, another, {
          label: 'H3', departure: now - 3 * HOUR, back: now + 3 * HOUR, partySize: third === 'known' ? 3 : null, members: [ANNA, BRUNO],
        });
        const future = await seed(f, withPhone, {
          label: 'Planned', departure: now + DAY, back: now + DAY + 4 * HOUR, partySize: 5, members: [CARLA],
        });
        const cases = [
          [h1, { size: '1 person', counter: '1 of 1', contact: withPhone, members: [] }],
          [h2, {
            size: '4 people', counter: '2 of 4', contact: withoutPhone, members: [SARA],
            note: '2 additional members — details not provided.',
          }],
          [h3, third === 'known'
            ? { size: '3 people', counter: '3 of 3', contact: another, members: [ANNA, BRUNO] }
            : { size: 'At least 3 people', counter: '3 identified', contact: another, members: [ANNA, BRUNO], note: UNKNOWN_TOTAL }],
        ];

        await login(page, staff);
        // An old fixture would change the count: the active list must hold only the hikes of this test.
        const active = await json(await page.request.get(ACTIVE_API));
        expect(active.map(({ id }) => id), 'Unrelated active hikes change the count. Use a clean, dedicated E2E database.')
          .toEqual([h1.id, h2.id, h3.id]);
        expect(active.map(({ partySize }) => partySize)).toEqual([1, 4, third === 'known' ? 3 : null]);
        expect(active.map(({ hiker }) => hiker.phone)).toEqual([withPhone.phone, null, another.phone]);
        // The MH-24 pop-up would cover the page: no alert may be pending.
        expect(await json(await page.request.get('/api/staff/hike-alerts')), 'No MH-24 alert may be pending')
          .toEqual({ overdue: [], returned: [] });

        expect((await openActive(page)).map(({ id }) => id)).toEqual([h1.id, h2.id, h3.id]);
        await expect(page.getByText('Hikes in progress, by expected return time.', { exact: true })).toBeVisible();
        const count = third === 'known' ? '3 hikes · 8 people' : '3 hikes · at least 8 people';
        await expect(peopleCount(page)).toHaveText(count);
        await expect(activeList(page).locator(':scope > li')).toHaveCount(3);
        await expect(activeCard(page, future)).toHaveCount(0);
        await expect(goodToKnow(page).getByText('Party size and member details may not be provided for every hike.', { exact: true }))
          .toBeVisible();

        for (const [h, party] of cases) {
          const card = activeCard(page, h);
          // The size is under the name of the hiker.
          const nameBox = await heading(card, fullName(h.owner)).boundingBox();
          const sizeBox = await sizeLabel(card).boundingBox();
          expect(sizeBox.y).toBeGreaterThanOrEqual(nameBox.y + nameBox.height - 1);
          await expandParty(card, { ...party, you: false });
          await expect(card.getByText('(You)')).toHaveCount(0);
        }
        await expect(page.getByRole('main').getByRole('button', { name: /edit|remove|specify|save/i })).toHaveCount(0);
        await expect(page.getByRole('main').getByRole('textbox')).toHaveCount(0);
        await expect(page.getByRole('main').getByRole('spinbutton')).toHaveCount(0);

        const [refreshed] = await Promise.all([responseFor(page, ACTIVE_API), button(page, 'Refresh').click()]);
        expect((await json(refreshed)).map(({ id }) => id)).toEqual([h1.id, h2.id, h3.id]);
        await expect(peopleCount(page)).toHaveText(count);
        for (const [h, party] of cases) await expectExpanded(activeCard(page, h), { ...party, you: false });
      });
    }
  });
}

// ---------- Scenario 19: the layout of Check your hike ----------

for (const [layout, viewport] of [['desktop', DESKTOP], ['phone', PHONE]]) {
  test.describe(layout, () => {
    test.use({ viewport });

    test('S19 — Check your hike fits the screen', async ({ page, scenario: f }) => {
      const owner = await createUser(f);
      const h = newHike(f, 'Large party', { passagePoints: ['Colle Basso', 'Pian dei Fiori', 'Lago Chiaretto', 'Forcella Alta'] });
      h.route = `Ridge path ${f.token}\nThen down the south valley\nBack along the stream`;
      const companions = Array.from({ length: 8 }, (_, i) => ({
        firstName: `Member${String.fromCharCode(65 + i)}`, lastName: `Party${i + 1}`, phone: i % 2 ? null : `+39 333 000 00${i}${i}`,
      }));
      await login(page, owner);
      await loadMyHikes(page);
      const r = await reachReview(page, h);
      for (const member of companions) await specifyMember(r, member);
      await button(r, 'Discard details').click();
      await expectDraft(r, { contact: owner, partySize: null, members: companions });
      await expectSummary(r, h, { registering: true });

      const summary = heading(r, 'Review hike').locator('xpath=..');
      const party = partyHeading(r).locator('xpath=..');
      const list = memberList(r);
      const ownScroll = () => list.evaluate((element) => element.scrollHeight > element.clientHeight + 1
        && ['auto', 'scroll'].includes(getComputedStyle(element).overflowY));
      const fixed = [contactRow(r), addMember(r), counter(r), button(r, 'Back'), button(r, 'Register hike')];

      if (layout === 'desktop') {
        // The review on the left and the party on the right.
        const left = await summary.boundingBox();
        const right = await party.boundingBox();
        expect(right.x).toBeGreaterThanOrEqual(left.x + left.width - 1);
        expect(right.y).toBeLessThan(left.y + left.height);
        expect(left.y).toBeLessThan(right.y + right.height);
        // The list of companions scrolls by itself; the contact, the add button, the counter and the footer stay.
        expect(await ownScroll()).toBe(true);
        for (const element of fixed) await expect(element).toBeInViewport();
        await memberRows(r).last().scrollIntoViewIfNeeded();
        await expect(memberRows(r).last()).toBeInViewport();
        expect(await list.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
        for (const element of fixed) await expect(element).toBeInViewport();
      } else {
        // One sheet: Review hike above Party members, no list scrolling by itself.
        const top = await heading(r, 'Review hike').boundingBox();
        const below = await partyHeading(r).boundingBox();
        expect(top.y + top.height).toBeLessThanOrEqual(below.y);
        expect(await ownScroll()).toBe(false);
        for (const [i, member] of companions.entries()) {
          await memberRows(r).nth(i).scrollIntoViewIfNeeded();
          await expect(memberRows(r).nth(i)).toBeInViewport();
          await expect(editMember(r, member)).toBeInViewport();
        }
        // The last companion can be edited; the name fields are one under the other.
        const last = companions.at(-1);
        await editMember(r, last).click();
        await expect(heading(r, 'Edit member details')).toBeVisible();
        await expect(field(r, 'First name')).toHaveValue(last.firstName);
        const first = await field(r, 'First name').boundingBox();
        const second = await field(r, 'Last name').boundingBox();
        expect(first.y + first.height).toBeLessThanOrEqual(second.y);
        await button(r, 'Cancel editing').scrollIntoViewIfNeeded();
        await button(r, 'Cancel editing').click();
        await expectFormClosed(r);
        await expect(button(r, 'Back')).toBeInViewport();
        await expect(button(r, 'Register hike')).toBeInViewport();
        // Nothing overflows the width of the screen.
        const box = await r.boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(PHONE.width);
        expect(await r.evaluate((element) => [...element.querySelectorAll('*')]
          .every((child) => child.getBoundingClientRect().right <= window.innerWidth + 1))).toBe(true);
      }

      // Nothing behind the dialog can be reached: it is modal, and a point outside it hits the dialog.
      expect(await r.evaluate((element) => element.matches(':modal'))).toBe(true);
      const behind = await heading(page, 'My hikes').boundingBox();
      expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('dialog') !== null,
        { x: behind.x + 2, y: behind.y + behind.height / 2 })).toBe(true);
    });
  });
}
