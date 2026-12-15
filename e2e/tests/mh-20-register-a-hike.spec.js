// MH-20 — Register a hike (MH-158 / MH-203 / MH-204).
// Acceptance tests for docs/e2e-definitions/MH-20-register-a-hike-e2e-scenarios.md.
// Real browser, API, PostgreSQL and Mailpit. No intercepted or mocked responses.
// S7: page.clock controls browser Date only. The backend runs on its real clock.
// The exact server-minute boundary (07:30:45, 07:30 accepted, 07:29 rejected)
// is covered with an injected clock in server/test/usecases/registerHike.test.js.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { expect, test as base } from '@playwright/test';

const requireServer = createRequire(new URL('../../server/package.json', import.meta.url));
const serverEnvFile = new URL('../../server/.env', import.meta.url);
const serverEnv = existsSync(serverEnvFile) ? parseEnv(readFileSync(serverEnvFile, 'utf8')) : {};
const PASSWORD = 'quota-e2e-mh20';
const ZONE = process.env.HUT_TIME_ZONE ?? serverEnv.HUT_TIME_ZONE ?? 'Europe/Rome';
const MAILPIT = process.env.MAILPIT_URL?.replace(/\/+$/, '');
const HUT = 'Rifugio Alpe Lunga';
const HUT_LABEL = `${HUT} · 2.450 m`;
const PATH = '/api/hikes';
const PAST = 'The departure cannot be in the past.';
const RETURN_ERROR = 'The return must be after the departure.';
const FIRST = {
  destination: 'Passo Alpe Lunga', route: 'Ridge path, then down the south valley',
  passagePoints: ['Colle Basso', 'Pian dei Fiori'],
};
const SECOND = {
  destination: 'Cima Rossa', route: 'Normal route, same way back', passagePoints: ['Bivacco Nord'],
};
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const parts = (date, options) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', options)
  .formatToParts(date).map(({ type, value }) => [type, value]));
const addDays = (day, offset) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
};
const hutDay = (instant = new Date()) => {
  const p = parts(instant, { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
  return `${p.year}-${p.month}-${p.day}`;
};
const dayName = (day) => {
  const date = new Date(`${day}T12:00:00Z`);
  return `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
};
const cardMoment = (moment) => `${dayName(moment.slice(0, 10))} · ${moment.slice(11)}`;
const mailMoment = (moment) => `${new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric',
}).format(new Date(`${moment.slice(0, 10)}T12:00:00Z`))}, ${moment.slice(11)}`;
const subject = (destination) => `Your hike is registered: ${destination}`;
const interval = (day, from = '09:00', to = '13:00', endDay = day) => ({
  departureAt: `${day}T${from}`, returnAt: `${endDay}T${to}`,
});
let pool;
let passwordHash;
const sql = async (query, params = []) => (await pool.query(query, params)).rows;
const databaseName = (url) => decodeURIComponent(new URL(url).pathname.slice(1));

// Read prerequisites at runtime so --list does not need a database or Mailpit.
async function requireEnvironment(request) {
  const url = process.env.E2E_DATABASE_URL;
  expect(url, 'Set E2E_DATABASE_URL to a dedicated test database').toBeTruthy();
  const database = databaseName(url);
  expect(database, 'E2E_DATABASE_URL must specify a database').toBeTruthy();
  expect(database, 'Do not use the default development database').not.toBe('mountain_hut');
  // Other specs can copy the E2E URL into DATABASE_URL during discovery.
  const inheritedDatabase = process.env.DATABASE_URL === url ? undefined : process.env.DATABASE_URL;
  for (const developmentUrl of [inheritedDatabase, serverEnv.DATABASE_URL].filter(Boolean)) {
    expect(database, 'Do not use the configured development database').not.toBe(databaseName(developmentUrl));
  }

  // The launcher sets DATABASE_URL, while test mode makes the app select TEST_DATABASE_URL.
  expect(process.env.NODE_ENV ?? serverEnv.NODE_ENV, 'Run E2E without NODE_ENV=test').not.toBe('test');
  const clientDir = new URL('../../client/', import.meta.url);
  const { loadEnv } = createRequire(new URL('package.json', clientDir))('vite');
  const clientEnv = loadEnv('development', fileURLToPath(clientDir));
  expect(clientEnv.VITE_HUT_TIME_ZONE ?? 'Europe/Rome', 'The frontend and backend must use the same hut timezone').toBe(ZONE);
  expect(MAILPIT, 'Set MAILPIT_URL and route backend SMTP to Mailpit; email checks are mandatory').toBeTruthy();
  expect((await request.get(`${MAILPIT}/api/v1/info`)).ok(), 'Mailpit must be reachable').toBe(true);
  return { url, database };
}

async function searchMail(api, query) {
  const response = await api.get(`${MAILPIT}/api/v1/search`, { params: { query, limit: 100 } });
  expect(response.ok(), await response.text()).toBe(true);
  const result = await response.json();
  // Mailpit may represent an empty result as null. Do not mask malformed nonempty responses.
  if (result.messages == null && (result.total === 0 || result.count === 0 || result.messages_count === 0)) return [];
  expect(Array.isArray(result.messages)).toBe(true);
  return result.messages;
}
const addressedMail = (api, email) => searchMail(api, `to:"${email}"`);
const matchingMail = async (api, email, destination) => (await addressedMail(api, email))
  .filter((message) => message.Subject === subject(destination));
const subjectMail = async (api, destination) => (await searchMail(api, `subject:"${subject(destination)}"`))
  .filter((message) => message.Subject === subject(destination));

const test = base.extend({
  scenario: async ({ request }, use) => {
    const f = { api: request, users: [], emails: [], uniqueSubjects: [], token: randomUUID(), sequence: 0 };
    // The database and launcher use the real host clock; derive one civil day per fixture.
    const [{ now }] = await sql('SELECT now() AS now');
    f.today = hutDay(now);
    f.day = addDays(f.today, 7);
    try {
      await use(f);
    } finally {
      // Delete fixture-account rows and uniquely marked fixture hikes, even if a defect saved
      // one under the wrong account. Never delete a foreign account or a shared template by name.
      try {
        if (f.users.length || f.uniqueSubjects.length) {
          const client = await pool.connect();
          try {
            await client.query('BEGIN');
            await client.query('DELETE FROM hike WHERE hiker_id = ANY($1::integer[]) OR destination = ANY($2::text[])', [f.users, f.uniqueSubjects]);
            await client.query('DELETE FROM app_user WHERE id = ANY($1::integer[]) AND email = ANY($2::text[])', [f.users, f.emails]);
            await client.query('COMMIT');
          } catch (error) {
            await client.query('ROLLBACK');
            throw error;
          } finally { client.release(); }
        }
      } finally {
        // Also remove mail for uniquely marked destinations if a regression mailed the wrong account.
        const owned = (await Promise.all([
          ...f.emails.map((email) => addressedMail(f.api, email)),
          ...f.uniqueSubjects.map((destination) => subjectMail(f.api, destination)),
        ])).flat();
        const IDs = [...new Set(owned.map(({ ID }) => ID))];
        if (IDs.length) {
          const removed = await f.api.delete(`${MAILPIT}/api/v1/messages`, { data: { IDs } });
          expect(removed.ok(), await removed.text()).toBe(true);
        }
      }
    }
  },
});

test.use({ timezoneId: ZONE });
test.beforeAll(async ({ request }) => {
  const { url, database } = await requireEnvironment(request);
  const { Pool } = requireServer('pg');
  pool = new Pool({ connectionString: url });
  const { hash } = await import('../../server/src/passwordHasher.js');
  passwordHash = await hash(PASSWORD);
  const [connected] = await sql('SELECT current_database() AS database');
  expect(connected.database).toBe(database);
  await sql('SELECT id, start_point, passage_points FROM hike LIMIT 0');
});
test.afterAll(async () => { if (pool) await pool.end(); });

async function user(f, role = 'HIKER') {
  const email = `mh20-${f.token}-${++f.sequence}@example.com`;
  f.emails.push(email);
  const [row] = await sql(`INSERT INTO app_user (first_name, last_name, email, role, password_hash)
    VALUES ($1, $2, $3, $4, $5) RETURNING id`, ['E2E', `MH20 ${f.token}`, email, role, passwordHash]);
  f.users.push(row.id);
  return { id: row.id, email, role };
}
function hike(f, overrides = {}) {
  const marker = `${f.token}-${++f.sequence}`;
  const data = {
    destination: `Summit ${marker}`, route: `Route ${marker}`, passagePoints: [],
    ...interval(f.day), ...overrides,
  };
  if (data.destination.includes(f.token)) f.uniqueSubjects.push(data.destination);
  return data;
}
function payload(h) {
  return {
    destination: h.destination.trim(), route: h.route.trim(),
    passagePoints: h.passagePoints.map((p) => p.trim()).filter(Boolean),
    departureAt: h.departureAt, returnAt: h.returnAt,
  };
}
const dto = (h) => ({ ...payload(h), start: null });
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

async function stored(owner) {
  return sql('SELECT * FROM hike WHERE hiker_id = $1 ORDER BY departure_at, id', [owner.id]);
}
async function storedDtos(owner) {
  return sql(`SELECT id, start_point AS start, destination, route, passage_points AS "passagePoints",
    to_char(departure_at AT TIME ZONE $2, 'YYYY-MM-DD"T"HH24:MI') AS "departureAt",
    to_char(return_at AT TIME ZONE $2, 'YYYY-MM-DD"T"HH24:MI') AS "returnAt"
    FROM hike WHERE hiker_id = $1 ORDER BY departure_at, id`, [owner.id, ZONE]);
}
async function seed(owner, h) {
  const data = dto(h);
  const [row] = await sql(`INSERT INTO hike (hiker_id, start_point, destination, route, passage_points, departure_at, return_at)
    VALUES ($1,$2,$3,$4,$5,$6::timestamp AT TIME ZONE $8,$7::timestamp AT TIME ZONE $8) RETURNING id`,
  [owner.id, data.start, data.destination, data.route, data.passagePoints, data.departureAt, data.returnAt, ZONE]);
  return { id: row.id, ...data };
}
const responseFor = (page, method, path = PATH) => page.waitForResponse((response) =>
  new URL(response.url()).pathname === path && response.request().method() === method);
const observe = (page) => {
  const posts = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === PATH && request.method() === 'POST') posts.push(request.postDataJSON());
  });
  return posts;
};
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const dialog = (page) => page.getByRole('dialog', { name: 'Register a hike', exact: true });
const reviewDialog = (page) => page.getByRole('dialog', { name: 'Check your hike', exact: true });
const field = (d, name) => d.getByRole('textbox', { name, exact: true });
const day = (d, name) => d.getByLabel(`${name}, day`, { exact: true });
const time = (d, name) => button(d, `${name}, time`);
const points = (d) => d.getByRole('list', { name: 'Passage points', exact: true });
const point = (d, i) => field(points(d), `Passage point ${i + 1}`);
const radio = (d, template) => d.getByRole('radio', { name: new RegExp(`^${esc(template.destination)}(?:\\s|$)`) });
const list = (page) => page.getByRole('list', { name: 'Your hikes', exact: true });
const card = (page, h) => list(page).getByRole('listitem', { name: `Hike to ${h.destination}`, exact: true });
const toggleName = (count, expanded) => `${expanded ? 'Hide' : 'Show'} ${count} passage ${count === 1 ? 'point' : 'points'}`;

async function login(page, owner) {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(owner.email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  const answer = responseFor(page, 'POST', '/api/auth/login');
  await button(page, 'Log in').click();
  const response = await answer;
  expect(response.status(), await response.text()).toBe(200);
  await expect(page).toHaveURL(owner.role === 'HIKER' ? /\/book(?:[/?#]|$)/ : /\/slots(?:[/?#]|$)/);
}
async function navHikes(page) {
  const menu = button(page, 'Open menu');
  const link = page.getByRole('link', { name: 'My hikes', exact: true });
  await expect(menu.or(link)).toBeVisible();
  if (await menu.isVisible()) await menu.click();
  await expect(link).toBeVisible();
  const answer = responseFor(page, 'GET');
  await link.click();
  expect((await answer).status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'My hikes', exact: true })).toBeVisible();
}
async function load(page, reload = false) {
  const answer = responseFor(page, 'GET');
  if (reload) await page.reload(); else await page.goto('/hikes');
  const response = await answer;
  expect(response.status(), await response.text()).toBe(200);
  await expect(page.getByRole('heading', { name: 'My hikes', exact: true })).toBeVisible();
  return withoutState(await response.json());
}
async function setup(page, f, { clock, empty = true } = {}) {
  const owner = await user(f);
  if (clock) await page.clock.setFixedTime(clock);
  await login(page, owner);
  await navHikes(page);
  if (empty) await expect(page.getByRole('heading', { name: 'No registered hikes' })).toBeVisible();
  return { owner, posts: observe(page) };
}
async function open(page) {
  await button(page, 'Register a hike').click();
  const d = dialog(page);
  await expect(d).toBeVisible();
  return d;
}
async function setTime(page, d, name, value) {
  await time(d, name).click();
  const picker = page.getByRole('dialog', { name: `Choose ${name.toLowerCase()} time`, exact: true });
  await expect(picker).toBeVisible();
  await picker.getByRole('listbox', { name: `${name} hour`, exact: true }).selectOption(value.slice(0, 2));
  await picker.getByRole('listbox', { name: `${name} minute`, exact: true }).selectOption(value.slice(3));
  await button(picker, 'Done').click();
  await expect(picker).toBeHidden();
  await expect(time(d, name)).toHaveText(value);
}
async function setDates(page, d, h, missing = '') {
  for (const [label, moment, prefix] of [['Departure', h.departureAt, 'departure'], ['Expected return', h.returnAt, 'return']]) {
    if (missing !== `${prefix}Day`) await day(d, label).fill(moment.slice(0, 10));
    if (missing !== `${prefix}Time`) await setTime(page, d, label, moment.slice(11));
  }
}
async function addPoint(d, value) {
  const n = await points(d).getByRole('textbox').count();
  await button(d, 'Add a passage point').click();
  await expect(points(d).getByRole('textbox')).toHaveCount(n + 1);
  await point(d, n).fill(value);
}
async function assertPoints(d, expected) {
  await expect(points(d).getByRole('textbox')).toHaveCount(expected.length);
  for (const [i, value] of expected.entries()) await expect(point(d, i)).toHaveValue(value);
}
async function fill(page, d, h, missing = '') {
  await field(d, 'Hike destination').fill(h.destination);
  await field(d, 'Route').fill(h.route);
  await setDates(page, d, h, missing);
  for (const p of h.passagePoints) await addPoint(d, p);
}
async function assertDraft(d, h, missing = '') {
  await expect(d).toBeVisible();
  const route = d.getByRole('region', { name: 'Your route' });
  await expect(route.getByText('Starting point', { exact: true }).locator('..')).toHaveText(`Starting point${HUT_LABEL}`);
  await expect(route.getByText('Return to', { exact: true }).locator('..')).toHaveText(`Return to${HUT}`);
  await expect(route.getByRole('textbox')).toHaveCount(h.passagePoints.length + 1);
  await expect(field(d, 'Hike destination')).toHaveValue(h.destination);
  await expect(field(d, 'Hike destination')).toHaveAttribute('required', '');
  await expect(field(d, 'Route')).toHaveValue(h.route);
  await assertPoints(d, h.passagePoints);
  for (const [label, moment, prefix] of [['Departure', h.departureAt, 'departure'], ['Expected return', h.returnAt, 'return']]) {
    await expect(day(d, label)).toHaveValue(missing === `${prefix}Day` || !moment ? '' : moment.slice(0, 10));
    await expect(time(d, label)).toHaveText(missing === `${prefix}Time` || !moment ? '–:–' : moment.slice(11));
  }
}
const emptyDraft = { destination: '', route: '', passagePoints: [], departureAt: '', returnAt: '' };
async function assertEmptyDraft(d) {
  await assertDraft(d, emptyDraft);
  await expect(d.getByRole('radio', { checked: true })).toHaveCount(0);
}
async function selectTemplate(d, template) {
  await radio(d, template).click();
  await expect(radio(d, template)).toHaveAttribute('aria-checked', 'true');
}
async function liveList(page) {
  const response = await page.request.get(PATH);
  expect(response.status(), await response.text()).toBe(200);
  return withoutState(await response.json());
}
async function assertCard(page, h, { expanded } = {}) {
  const item = card(page, h);
  await expect(item).toBeVisible();
  await expect(item.getByRole('heading', { level: 3 })).toHaveText(h.destination);
  await expect(item.getByText(h.route, { exact: true })).toBeVisible();
  // The actual frontend uses a definition list; scope each value to its own term.
  await expect(item.locator('dl > div').filter({ has: page.getByText('Departure', { exact: true }) }).locator('dd')).toHaveText(cardMoment(h.departureAt));
  await expect(item.locator('dl > div').filter({ has: page.getByText('Return', { exact: true }) }).locator('dd')).toHaveText(cardMoment(h.returnAt));
  const route = item.getByRole('list', { name: 'Planned route', exact: true });
  // Use direct children: getByRole(listitem) also finds the nested passage list.
  const rows = route.locator(':scope > li');
  await expect(rows).toHaveCount(h.passagePoints.length ? 4 : 3);
  await expect(rows.first().getByText(HUT, { exact: true })).toBeVisible();
  await expect(rows.first().getByText('Starting point', { exact: true })).toBeVisible();
  await expect(rows.nth(-2).getByText(h.destination, { exact: true })).toBeVisible();
  await expect(rows.nth(-2).getByText('Hike destination', { exact: true })).toBeVisible();
  await expect(rows.last().getByText(HUT, { exact: true })).toBeVisible();
  await expect(rows.last().getByText('Return point', { exact: true })).toBeVisible();
  if (!h.passagePoints.length) {
    await expect(item.getByRole('button', { name: /passage points?/ })).toHaveCount(0);
  } else {
    const control = item.getByRole('button', { name: /^(Show|Hide) \d+ passage points?$/ });
    if (expanded !== undefined) {
      await expect(control).toHaveText(toggleName(h.passagePoints.length, expanded));
      await expect(control).toHaveAttribute('aria-expanded', String(expanded));
    }
    if ((await control.getAttribute('aria-expanded')) === 'false') await control.click();
    await expect(control).toHaveText(toggleName(h.passagePoints.length, true));
    await expect(control).toHaveAttribute('aria-expanded', 'true');
    await expect(item.getByRole('list', { name: 'Passage points', exact: true }).getByRole('listitem')).toHaveText(h.passagePoints);
  }
}
const ordered = (hikes) => [...hikes].sort((a, b) => a.departureAt.localeCompare(b.departureAt) || a.id - b.id);
async function assertList(page, expected, reload = false) {
  if (reload) expect(await load(page, true)).toEqual(ordered(expected));
  if (!expected.length) {
    await expect(page.getByRole('heading', { name: 'No registered hikes' })).toBeVisible();
    await expect(list(page)).toHaveCount(0);
  } else {
    await expect(list(page).locator(':scope > li')).toHaveCount(expected.length);
    await expect(list(page).locator(':scope > li > div h3')).toHaveText(ordered(expected).map((h) => h.destination));
    for (const h of expected) await assertCard(page, h, reload ? { expanded: false } : {});
  }
}
async function confirmMail(f, owner, h) {
  let found;
  await expect.poll(async () => {
    found = await matchingMail(f.api, owner.email, h.destination);
    return found.length;
  }, { timeout: 10_000, message: 'Exactly one captured registration email' }).toBe(1);
  const response = await f.api.get(`${MAILPIT}/api/v1/message/${found[0].ID}`);
  expect(response.ok(), await response.text()).toBe(true);
  const message = await response.json();
  expect(message.Subject).toBe(subject(h.destination));
  expect(message.To.map(({ Address }) => Address)).toEqual([owner.email]);
  const lines = message.Text.split(/\r?\n/);
  for (const line of [`Starting point: ${HUT}`, `Hike destination: ${h.destination}`, `Return to: ${HUT}`, `Route: ${h.route}`,
    `Departure: ${mailMoment(h.departureAt)}`, `Expected return: ${mailMoment(h.returnAt)}`]) expect(lines).toContain(line);
  if (h.passagePoints.length) {
    const heading = lines.indexOf('Passage points, in order:');
    expect(heading).toBeGreaterThan(-1);
    expect(lines.slice(heading + 1, heading + 1 + h.passagePoints.length)).toEqual(h.passagePoints.map((p) => `- ${p}`));
    expect(lines[heading + 1 + h.passagePoints.length]).toBe('');
    expect(message.HTML).toContain('Passage points');
    // These fixtures use plain ASCII point names, so their HTML order can be compared directly.
    expect(message.HTML).toContain(h.passagePoints.join('<br>'));
  } else {
    expect(message.Text).not.toContain('Passage points');
    expect(message.HTML).not.toContain('Passage points');
  }
  expect(await matchingMail(f.api, owner.email, h.destination)).toHaveLength(1);
}
async function submit(page, f, t, h, expectedStatus = 201, { verifyReview = false } = {}) {
  const count = t.posts.length;
  const beforeReview = verifyReview ? await snapshot(f, t) : null;
  // MH-23: local validation opens the review; only confirmation sends the POST.
  await button(dialog(page), 'Review hike').click();
  const review = reviewDialog(page);
  await expect(review).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
  expect(t.posts).toHaveLength(count);
  // Preserve the explicit reachability check for the final registration action.
  const confirm = button(review, 'Register hike');
  await confirm.scrollIntoViewIfNeeded();
  await expect(confirm).toBeInViewport();
  // S1 checks that opening the review has no persistent or email side effects.
  if (verifyReview) expect(await snapshot(f, t)).toEqual(beforeReview);
  expect(t.posts).toHaveLength(count);
  // The actual frontend reloads its list after a successful registration. Subscribe before submit.
  const refresh = expectedStatus === 201 ? responseFor(page, 'GET') : null;
  refresh?.catch(() => {});
  const [response] = await Promise.all([
    responseFor(page, 'POST'), confirm.click(),
  ]);
  expect(response.status(), await response.text()).toBe(expectedStatus);
  expect(t.posts.slice(count)).toEqual([{ ...payload(h), partySize: null, partyMembers: [] }]);
  let body = await response.json();
  if (expectedStatus !== 201) {
    await expect(review).toBeVisible();
    await expect(button(review, 'Register hike')).toBeEnabled();
    return body;
  }
  body = withoutState(body);
  expect(body).toEqual({ id: expect.any(Number), ...dto(h) });
  await expect(review).toHaveCount(0);
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'is registered.' })).toHaveText(
    `Your hike to ${body.destination} is registered. We emailed the confirmation to ${t.owner.email}.`);
  await assertCard(page, body, { expanded: body.passagePoints.length > 0 });
  const refreshed = await refresh;
  expect(refreshed.status(), await refreshed.text()).toBe(200);
  expect(withoutState(await refreshed.json())).toContainEqual(body);
  expect(await liveList(page)).toContainEqual(body);
  expect(await storedDtos(t.owner)).toContainEqual(body);
  await confirmMail(f, t.owner, body);
  return body;
}
async function persist(page, t, hikes) {
  expect(await storedDtos(t.owner)).toEqual(ordered(hikes));
  await assertList(page, hikes, true);
}
async function snapshot(f, t) {
  return { rows: await stored(t.owner), listed: await liveList(t.page), mail: (await addressedMail(f.api, t.owner.email)).map(({ ID }) => ID).sort() };
}
async function unchanged(f, t, before, destination) {
  expect(await stored(t.owner)).toEqual(before.rows);
  expect(await liveList(t.page)).toEqual(before.listed);
  expect((await addressedMail(f.api, t.owner.email)).map(({ ID }) => ID).sort()).toEqual(before.mail);
  expect(await matchingMail(f.api, t.owner.email, destination)).toEqual([]);
  if (f.uniqueSubjects.includes(destination)) {
    expect(await subjectMail(f.api, destination)).toEqual([]);
    expect(await sql('SELECT id FROM hike WHERE destination = $1', [destination])).toEqual([]);
  }
}
async function clientRefusal(page, f, t, h, error, control, missing = '') {
  const before = await snapshot(f, t);
  const count = t.posts.length;
  const d = dialog(page);
  await button(d, 'Review hike').click();
  await expect(reviewDialog(page)).toHaveCount(0);
  await expect(control).toHaveAttribute('aria-invalid', 'true');
  await expect(control).toHaveAccessibleDescription(error);
  // The time button also describes its chosen time; use the actual error paragraph.
  await expect(d.getByText(error, { exact: true })).toBeVisible();
  await expect(d.getByText('Nothing has been saved.', { exact: true })).toBeVisible();
  await assertDraft(d, h, missing);
  await unchanged(f, t, before, h.destination);
  expect(t.posts).toHaveLength(count);
}
const session = async (page, f, options) => ({ page, ...await setup(page, f, options) });

// The two phone variants use Chromium mobile emulation, not just a resized desktop tab.
function layoutTest(name, mobile, body) {
  if (!mobile) {
    test(name, body);
    return;
  }
  test.describe('Phone emulation', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    test(name, body);
  });
}

// Keep all input and expected values independent of production UI helper functions.
const custom = (f) => ({
  passagePoints: [`North ${f.token}`, `South ${f.token}`],
});
async function register(page, f, t, h) {
  const d = await open(page);
  await assertEmptyDraft(d);
  await fill(page, d, h);
  await assertDraft(d, h);
  return submit(page, f, t, h);
}
async function fixedInstant(local) {
  const [{ instant }] = await sql('SELECT $1::timestamp AT TIME ZONE $2 AS instant', [local, ZONE]);
  return instant;
}
async function assertNoMealBooking(owner) {
  const [{ count }] = await sql('SELECT count(*)::int AS count FROM booking WHERE hiker_id = $1', [owner.id]);
  expect(count).toBe(0);
}
async function assertSelectionOnly(page, f, t, d, template, expected) {
  const before = await snapshot(f, t);
  const count = t.posts.length;
  await selectTemplate(d, template);
  await assertDraft(d, expected);
  expect(t.posts).toHaveLength(count);
  await unchanged(f, t, before, expected.destination);
}

// S1 — Manual registration with no meal booking or intermediate points.
test('S1: register a manual hike from the hut', async ({ page, scenario: f }) => {
  const t = await session(page, f);
  await expect(page.getByRole('complementary', { name: 'Good to know' }).getByRole('listitem').first())
    .toHaveText('All hikes must start and end at the hut.');
  await assertNoMealBooking(t.owner);
  const h = hike(f);
  const d = await open(page);
  await assertEmptyDraft(d);
  // A nested native dialog must consume Escape without discarding the registration.
  await field(d, 'Hike destination').fill(h.destination);
  await time(d, 'Departure').click();
  const picker = page.getByRole('dialog', { name: 'Choose departure time', exact: true });
  await expect(picker).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await assertDraft(d, { ...emptyDraft, destination: h.destination });
  await expect(d.getByRole('radio', { checked: true })).toHaveCount(0);
  expect(t.posts).toEqual([]);
  await fill(page, d, h);
  await expect(d.getByRole('radio', { checked: true })).toHaveCount(0);
  const saved = await submit(page, f, t, h, 201, { verifyReview: true });
  expect(saved.start).toBeNull();
  await persist(page, t, [saved]);
  await assertNoMealBooking(t.owner);
});

// S2 — Independent same-day and overnight variants; exercise the phone sheet as well.
for (const overnight of [false, true]) {
  layoutTest(`S2: hut round trip with ${overnight ? 'next-day return on phone' : 'same-day return on desktop'}`, overnight, async ({ page, scenario: f }) => {
    const t = await session(page, f);
    const { passagePoints } = custom(f);
    if (overnight) passagePoints.push('Ridge', 'Saddle', 'Lake', 'Bivouac', 'Pass', 'Meadow');
    const h = hike(f, { passagePoints, ...interval(f.day, '09:00', '13:00', overnight ? addDays(f.day, 1) : f.day) });
    const d = await open(page);
    await assertEmptyDraft(d);
    await fill(page, d, h);
    await assertDraft(d, h);
    const returnRow = d.getByText('Return to', { exact: true });
    await returnRow.scrollIntoViewIfNeeded();
    await expect(returnRow).toBeInViewport();
    const saved = await submit(page, f, t, h);
    await persist(page, t, [saved]);
  });
}

test('S2: direct registration cannot override the hut starting point', async ({ page, scenario: f }) => {
  const t = await session(page, f);
  const h = hike(f, custom(f));
  const before = await snapshot(f, t);
  const response = await page.request.post(PATH, { data: { ...payload(h), start: 'Pian del Re' } });

  expect(response.status()).toBe(400);
  expect(await response.json()).toMatchObject({ message: 'start must be null (the hut)' });
  await unchanged(f, t, before, h.destination);
});

// S3 — Template selection is local only; it must not choose dates or persist anything.
test('S3: select and register a predefined hike', async ({ page, scenario: f }) => {
  const t = await session(page, f);
  const d = await open(page);
  await assertEmptyDraft(d);
  const draft = { ...emptyDraft, ...FIRST };
  await assertSelectionOnly(page, f, t, d, FIRST, draft);
  const h = { ...draft, ...interval(f.day) };
  await setDates(page, d, h);
  await assertDraft(d, h);
  const saved = await submit(page, f, t, h);
  await persist(page, t, [saved]);
});

// S4 — Editing and switching must not mutate the predefined templates.
for (const switching of [false, true]) {
  layoutTest(`S4: ${switching ? 'switch predefined hikes and preserve the hut and times on phone' : 'customize predefined hike'}`, switching, async ({ page, scenario: f }) => {
    const t = await session(page, f);
    const d = await open(page);
    await assertEmptyDraft(d);
    await assertSelectionOnly(page, f, t, d, FIRST, { ...emptyDraft, ...FIRST });
    const edited = hike(f, { passagePoints: [`Edited ${f.token}`, FIRST.passagePoints[1]] });
    await setDates(page, d, edited);
    await field(d, 'Hike destination').fill(edited.destination);
    await field(d, 'Route').fill(edited.route);
    await point(d, 0).fill(edited.passagePoints[0]);
    await assertDraft(d, edited);
    const h = switching ? { ...edited, ...SECOND } : edited;
    if (switching) {
      await assertSelectionOnly(page, f, t, d, SECOND, h);
      await expect(radio(d, FIRST)).toHaveAttribute('aria-checked', 'false');
    }
    const saved = await submit(page, f, t, h);
    await persist(page, t, [saved]);
    const fresh = await open(page);
    await assertEmptyDraft(fresh);
    // In the customization variant the first template's destination is not the edited destination.
    await assertSelectionOnly(page, f, t, fresh, FIRST, { ...emptyDraft, ...FIRST });
    await button(fresh, 'Close').click();
    await expect(fresh).toHaveCount(0);
  });
}

// S5 — Pointer events, not HTML5 drag-and-drop: the implementation uses pointer capture.
for (const pointer of [true, false]) {
  test(`S5: edit, remove, trim and reorder passage points by ${pointer ? 'pointer drag' : 'keyboard'}`, async ({ page, scenario: f }) => {
    const t = await session(page, f);
    const names = pointer ? ['A', 'B', 'C', 'D', 'E', 'F', 'G'] : ['A', 'B', 'C', 'D'];
    const initial = hike(f, { passagePoints: names });
    const d = await open(page);
    await fill(page, d, initial);
    await assertDraft(d, initial);
    if (pointer) {
      const lower = point(d, names.length - 1);
      await lower.scrollIntoViewIfNeeded();
      await expect(lower).toBeInViewport();
      expect(await points(d).evaluate((el) => el.scrollHeight > el.clientHeight && el.scrollTop > 0)).toBe(true);
      await expect(d.getByText('Return to', { exact: true })).toBeInViewport();
    }
    await point(d, 1).fill('  B revised  ');
    await button(points(d).getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Remove C', exact: true }) }), 'Remove C').click();
    await addPoint(d, '');
    const remaining = ['A', '  B revised  ', 'D', ...(pointer ? ['E', 'F', 'G'] : []), ''];
    await assertPoints(d, remaining);
    const handle = button(points(d), 'Move D');
    if (pointer) {
      const firstRow = points(d).getByRole('listitem').first();
      // First and third rows fit in the desktop route editor together. Re-read geometry after scrolling.
      await handle.scrollIntoViewIfNeeded();
      await firstRow.scrollIntoViewIfNeeded();
      await expect(handle).toBeInViewport();
      await expect(firstRow).toBeInViewport();
      const from = await handle.boundingBox();
      const to = await firstRow.boundingBox();
      expect(from).not.toBeNull();
      expect(to).not.toBeNull();
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
      await page.mouse.down();
      try {
        await page.mouse.move(from.x + from.width / 2, to.y + to.height * 0.35, { steps: 12 });
      } finally { await page.mouse.up(); }
    } else {
      await handle.focus();
      await expect(handle).toBeFocused();
      await page.keyboard.press('ArrowUp');
      await expect(point(d, 1)).toHaveValue('D');
      await expect(handle).toBeFocused();
      await page.keyboard.press('ArrowUp');
    }
    const h = { ...initial, passagePoints: ['D', 'A', '  B revised  ', ...(pointer ? ['E', 'F', 'G'] : []), ''] };
    await assertDraft(d, h);
    await button(d, 'Review hike').scrollIntoViewIfNeeded();
    await expect(button(d, 'Review hike')).toBeInViewport();
    const saved = await submit(page, f, t, h);
    await persist(page, t, [saved]);
  });
}

// S6 — One missing value per fresh fixture; the time picker has no clear action, so omit it initially.
const requiredCases = [
  ['destination', 'Enter a hike destination.', 'Hike destination'],
  ['route', 'Describe your route.', 'Route'],
  ['departureDay', 'Choose the departure day and time.', 'Departure'],
  ['departureTime', 'Choose the departure day and time.', 'Departure'],
  ['returnDay', 'Choose the return day and time.', 'Expected return'],
  ['returnTime', 'Choose the return day and time.', 'Expected return'],
];
for (const [missing, error, label] of requiredCases) {
  test(`S6: missing ${missing} is rejected and corrected`, async ({ page, scenario: f }) => {
    const t = await session(page, f);
    const valid = hike(f, custom(f));
    const d = await open(page);
    const text = ['destination', 'route'].includes(missing);
    const invalid = text ? { ...valid, [missing]: missing === 'route' ? '   ' : '' } : valid;
    await fill(page, d, invalid, missing);
    const control = text ? field(d, label) : day(d, label);
    await clientRefusal(page, f, t, invalid, error, control, missing);
    if (!text) await expect(time(d, label)).toHaveAttribute('aria-invalid', 'true');
    if (text) await field(d, label).fill(valid[missing]);
    else {
      const moment = missing.startsWith('departure') ? valid.departureAt : valid.returnAt;
      if (missing.endsWith('Day')) await day(d, label).fill(moment.slice(0, 10));
      else await setTime(page, d, label, moment.slice(11));
    }
    await assertDraft(d, valid);
    const saved = await submit(page, f, t, valid);
    await persist(page, t, [saved]);
  });
}

// S7 — Only browser Date is fixed. The real backend clock is never replaced.
for (const variant of ['past day', 'earlier time today', 'stale browser', 'current browser minute']) {
  test(`S7: ${variant}`, async ({ page, scenario: f }) => {
    const stale = variant === 'stale browser';
    const reference = stale ? addDays(f.today, -2) : f.day;
    const fixed = await fixedInstant(`${reference}T12:30:45`);
    const t = await session(page, f, { clock: fixed });
    const valid = hike(f, { ...custom(f), ...interval(addDays(f.day, 1), '12:30', '16:00') });
    const departureAt = variant === 'past day' ? `${addDays(reference, -1)}T12:30`
      : variant === 'earlier time today' ? `${reference}T12:25`
        : stale ? `${addDays(f.today, -1)}T12:30` : `${reference}T12:30`;
    const attempted = { ...valid, departureAt };
    const d = await open(page);
    await fill(page, d, attempted);
    if (variant === 'current browser minute') {
      // This minute is in the future for the real server: proves browser acceptance plus real persistence,
      // NOT synchronized server-boundary E2E. The exact server boundary is in registerHike.test.js.
      const saved = await submit(page, f, t, attempted);
      await persist(page, t, [saved]);
      return;
    }
    if (stale) {
      const before = await snapshot(f, t);
      const body = await submit(page, f, t, attempted, 400);
      expect(body).toMatchObject({ code: 'DEPARTURE_IN_PAST' });
      const review = reviewDialog(page);
      await expect(review.getByRole('alert')).toHaveText(`${PAST} Go back to change the departure. Nothing has been saved.`);
      await button(review, 'Back').click();
      await expect(review).toHaveCount(0);
      await expect(day(d, 'Departure')).toHaveAttribute('aria-invalid', 'true');
      await expect(day(d, 'Departure')).toHaveAccessibleDescription(PAST);
      await expect(time(d, 'Departure')).toHaveAttribute('aria-invalid', 'true');
      await expect(d.getByText(PAST, { exact: true })).toBeVisible();
      await expect(d.getByText('Nothing has been saved.', { exact: true })).toBeVisible();
      await assertDraft(d, attempted);
      await unchanged(f, t, before, attempted.destination);
    } else await clientRefusal(page, f, t, attempted, PAST, day(d, 'Departure'));
    await day(d, 'Departure').fill(valid.departureAt.slice(0, 10));
    await setTime(page, d, 'Departure', valid.departureAt.slice(11));
    await assertDraft(d, valid);
    const saved = await submit(page, f, t, valid);
    await persist(page, t, [saved]);
  });
}

// S8 — A return must be strictly later, including across dates.
for (const variant of ['earlier time', 'earlier date', 'identical']) {
  test(`S8: ${variant} return is rejected and corrected`, async ({ page, scenario: f }) => {
    const t = await session(page, f);
    const valid = hike(f, { ...custom(f), ...interval(f.day, '09:00', '13:00', variant === 'earlier date' ? addDays(f.day, 1) : f.day) });
    const invalid = { ...valid, returnAt: variant === 'earlier time' ? `${f.day}T08:55` : variant === 'earlier date' ? `${addDays(f.day, -1)}T13:00` : valid.departureAt };
    const d = await open(page);
    await fill(page, d, invalid);
    await clientRefusal(page, f, t, invalid, RETURN_ERROR, day(d, 'Expected return'));
    await expect(time(d, 'Expected return')).toHaveAttribute('aria-invalid', 'true');
    await day(d, 'Expected return').fill(valid.returnAt.slice(0, 10));
    await setTime(page, d, 'Expected return', valid.returnAt.slice(11));
    await assertDraft(d, valid);
    const saved = await submit(page, f, t, valid);
    await persist(page, t, [saved]);
  });
}

// S9 — All five overlap shapes are real server refusals; preserve the first row byte-for-byte.
for (const [label, from, to] of [
  ['overlaps end', '12:00', '15:00'], ['contained', '10:00', '11:00'], ['identical', '09:00', '13:00'],
  ['overlaps beginning', '07:00', '10:00'], ['contains existing', '07:00', '15:00'],
]) {
  test(`S9: ${label} returns HIKE_OVERLAP and recovers`, async ({ page, scenario: f }) => {
    const t = await session(page, f);
    const original = await register(page, f, t, hike(f, { ...custom(f), ...interval(f.day) }));
    const before = await snapshot(f, t);
    const attempted = hike(f, { ...custom(f), ...interval(f.day, from, to) });
    const d = await open(page);
    await fill(page, d, attempted);
    const body = await submit(page, f, t, attempted, 409);
    expect(body).toMatchObject({ error: 'ConflictError', code: 'HIKE_OVERLAP', details: { hike: {
      destination: original.destination, departureAt: original.departureAt, returnAt: original.returnAt,
    } } });
    const review = reviewDialog(page);
    await expect(review.getByRole('alert')).toHaveText(`These times overlap your hike to ${original.destination} (${dayName(f.day)}, 09:00 – 13:00). Choose other times. Nothing has been saved.`);
    await button(review, 'Back').click();
    await expect(review).toHaveCount(0);
    await assertDraft(d, attempted);
    await unchanged(f, t, before, attempted.destination);
    const valid = { ...attempted, ...interval(f.day, '14:00', '16:00') };
    await setDates(page, d, valid);
    await assertDraft(d, valid);
    const saved = await submit(page, f, t, valid);
    expect((await stored(t.owner)).find(({ id }) => id === original.id)).toEqual(before.rows[0]);
    await persist(page, t, [original, saved]);
  });
}

// S10 — Half-open intervals: either shared endpoint is allowed.
for (const [label, offset, from, to] of [
  ['gap', 0, '12:00', '14:00'], ['starts at existing return', 0, '11:00', '13:00'],
  ['returns at existing departure', 0, '07:00', '09:00'], ['following day', 1, '09:00', '11:00'],
]) {
  test(`S10: ${label} is accepted`, async ({ page, scenario: f }) => {
    const t = await session(page, f);
    const original = await register(page, f, t, hike(f, { ...interval(f.day, '09:00', '11:00') }));
    const before = await stored(t.owner);
    const saved = await register(page, f, t, hike(f, { ...custom(f), ...interval(addDays(f.day, offset), from, to) }));
    expect((await stored(t.owner)).find(({ id }) => id === original.id)).toEqual(before[0]);
    await persist(page, t, [original, saved]);
  });
}

// S11 — Closing an unsaved draft must neither submit nor retain any draft state.
for (const predefined of [false, true]) {
  test(`S11: discard ${predefined ? 'predefined' : 'manual'} draft`, async ({ page, scenario: f }) => {
    const t = await session(page, f);
    const existing = await register(page, f, t, hike(f, custom(f)));
    const before = await snapshot(f, t);
    const count = t.posts.length;
    const d = await open(page);
    await assertEmptyDraft(d);
    const draft = hike(f, { ...custom(f), ...interval(addDays(f.day, 1)) });
    if (predefined) {
      await selectTemplate(d, FIRST);
      await field(d, 'Hike destination').fill(draft.destination);
      await field(d, 'Route').fill(draft.route);
      await setDates(page, d, draft);
      await assertDraft(d, { ...draft, passagePoints: FIRST.passagePoints });
    } else {
      await fill(page, d, draft);
      await assertDraft(d, draft);
    }
    await button(d, 'Close').click();
    await expect(d).toHaveCount(0);
    await unchanged(f, t, before, draft.destination);
    expect(t.posts).toHaveLength(count);
    const reopened = await open(page);
    await assertEmptyDraft(reopened);
    await button(reopened, 'Close').click();
    await expect(reopened).toHaveCount(0);
    expect(t.posts).toHaveLength(count);
    await persist(page, t, [existing]);
    const fresh = await open(page);
    await assertEmptyDraft(fresh);
    await button(fresh, 'Close').click();
    await expect(fresh).toHaveCount(0);
    expect(t.posts).toHaveLength(count);
  });
}

// S12 — Browser entry enforces maxlength, and the complete accepted values must survive reload.
test('S12: text length limits preserve the exact boundary values', async ({ page, scenario: f }) => {
  const t = await session(page, f);
  const d = await open(page);
  const boundary = (label, length) => {
    const prefix = `${label} ${f.token} `;
    return prefix + 'a'.repeat(length - prefix.length - 1) + 'Z';
  };
  const h = hike(f, { destination: boundary('Destination', 100), route: boundary('Route', 500), passagePoints: [boundary('Point', 100)] });
  await setDates(page, d, h);
  await addPoint(d, '');
  for (const [control, value] of [[field(d, 'Hike destination'), h.destination], [field(d, 'Route'), h.route], [point(d, 0), h.passagePoints[0]]]) {
    // fill uses browser input; then an actual keyboard attempt to add the next character.
    await control.fill(value);
    await control.focus();
    await control.evaluate((element) => {
      const end = element.value.length;
      element.setSelectionRange(end, end);
    });
    await control.pressSequentially('X');
    await expect(control).toHaveValue(value);
    await expect(control).toHaveAttribute('maxlength', String(value.length));
  }
  await expect(d.getByText('500 / 500', { exact: true })).toBeVisible();
  await assertDraft(d, h);
  const saved = await submit(page, f, t, h);
  await persist(page, t, [saved]);
});

test('S12: cannot add a 101st passage point', async ({ page, scenario: f }) => {
  test.setTimeout(90_000); // 100 actual browser clicks, not a bypass of the input limit.
  const t = await session(page, f);
  const d = await open(page);
  const h = hike(f);
  await fill(page, d, h);
  const before = await snapshot(f, t);
  const add = button(d, 'Add a passage point');
  for (let i = 0; i < 100; i += 1) {
    await add.click();
    await expect(points(d).getByRole('textbox')).toHaveCount(i + 1);
  }
  await expect(add).toBeDisabled();
  // Try a real pointer click on the native disabled button; do not force a DOM event.
  await add.scrollIntoViewIfNeeded();
  await expect(add).toBeInViewport();
  const bounds = await add.boundingBox();
  expect(bounds).not.toBeNull();
  await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await expect(points(d).getByRole('textbox')).toHaveCount(100);
  await assertDraft(d, { ...h, passagePoints: Array(100).fill('') });
  await button(d, 'Close').click();
  await expect(d).toHaveCount(0);
  expect(t.posts).toEqual([]);
  await unchanged(f, t, before, h.destination);
  await persist(page, t, []);
});

// S13 — Create later before earlier, insert the historical fixture last (as in backend PR #180).
test('S13: separate the ongoing hike from planned hikes in departure order', async ({ page, scenario: f }) => {
  const t = await session(page, f);
  await assertList(page, []);
  await expect(button(page, 'Register a hike')).toBeVisible();
  const later = await register(page, f, t, hike(f, { ...custom(f), ...interval(f.day, '15:00', '18:00') }));
  const earlier = await register(page, f, t, hike(f, { ...interval(f.day, '09:00', '13:00') }));
  const historical = await seed(t.owner, hike(f, { ...custom(f), ...interval(addDays(f.today, -7)) }));
  expect(later.id).toBeLessThan(earlier.id);
  expect(earlier.id).toBeLessThan(historical.id);
  const all = [historical, earlier, later];
  expect(await storedDtos(t.owner)).toEqual(all);
  for (const reload of [false, true]) {
    expect(await load(page, reload)).toEqual(all);
    const tabs = page.getByRole('tablist', { name: 'Your hikes' });
    await expect(tabs.getByRole('tab', { name: 'In progress 1', exact: true })).toHaveAttribute('aria-selected', 'true');
    await assertList(page, [historical]);
    await tabs.getByRole('tab', { name: 'Planned 2', exact: true }).click();
    await assertList(page, [earlier, later]);
    await tabs.getByRole('tab', { name: 'Finished 0', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'No finished hikes yet.' })).toBeVisible();
    await expect(list(page)).toHaveCount(0);
  }
});

// S14 — Existing cards start collapsed; just-registered cards with points start expanded.
async function exerciseToggle(page, h) {
  const item = card(page, h);
  const passageList = item.getByRole('list', { name: 'Passage points', exact: true });
  const show = button(item, toggleName(h.passagePoints.length, false));
  const hide = button(item, toggleName(h.passagePoints.length, true));
  const route = item.getByRole('list', { name: 'Planned route', exact: true });
  const rows = route.locator(':scope > li');
  const endpoints = async () => {
    await expect(rows.first().getByText(HUT, { exact: true })).toBeVisible();
    await expect(rows.nth(-2).getByText(h.destination, { exact: true })).toBeVisible();
    await expect(rows.last().getByText(HUT, { exact: true })).toBeVisible();
  };
  await expect(show).toHaveAttribute('aria-expanded', 'false');
  await expect(passageList).toBeHidden();
  await endpoints();
  await show.click();
  await expect(hide).toHaveAttribute('aria-expanded', 'true');
  await expect(passageList.getByRole('listitem')).toHaveText(h.passagePoints);
  await endpoints();
  await hide.click();
  await expect(show).toHaveAttribute('aria-expanded', 'false');
  await expect(passageList).toBeHidden();
  await endpoints();
}
test('S14: expand and collapse saved routes and auto-expand a new hike', async ({ page, scenario: f }) => {
  const t = await session(page, f);
  const fixtures = [];
  for (const [offset, passagePoints] of [[0, []], [1, ['One point']], [2, ['First point', 'Second point', 'Third point']]]) {
    fixtures.push(await seed(t.owner, hike(f, { ...custom(f), passagePoints, ...interval(addDays(f.day, offset)) })));
  }
  expect(await load(page)).toEqual(fixtures);
  const before = await stored(t.owner);
  for (let iteration = 0; iteration < 2; iteration += 1) {
    await assertCard(page, fixtures[0]);
    for (const h of fixtures.slice(1)) await exerciseToggle(page, h);
    expect(await stored(t.owner)).toEqual(before);
    expect(await liveList(page)).toEqual(fixtures);
    if (!iteration) expect(await load(page, true)).toEqual(fixtures);
  }
  const saved = await register(page, f, t, hike(f, { ...custom(f), ...interval(addDays(f.day, 3)) }));
  await expect(button(card(page, saved), toggleName(saved.passagePoints.length, true))).toBeVisible();
  await persist(page, t, [...fixtures, saved]);
});

// S15 — Real Mailpit message, exactly one, correct recipient and full ordered details.
for (const withPoints of [true, false]) {
  test(`S15: confirmation email for a hut round trip ${withPoints ? 'with ordered points' : 'without points'}`, async ({ page, scenario: f }) => {
    const t = await session(page, f);
    const h = hike(f, withPoints ? custom(f) : {});
    expect(await addressedMail(f.api, t.owner.email)).toEqual([]);
    expect(await matchingMail(f.api, t.owner.email, h.destination)).toEqual([]);
    const saved = await register(page, f, t, h); // submit verifies both the notice and actual email.
    await persist(page, t, [saved]);
    expect(await addressedMail(f.api, t.owner.email)).toHaveLength(1);
  });
}

// S16 — Separate browser contexts and real sessions; the same interval is legal for different hikers.
test('S16: two hikers register the same interval without leaking data', async ({ page, browser, baseURL, scenario: f }) => {
  const otherContext = await browser.newContext({ baseURL, timezoneId: ZONE });
  try {
    const otherPage = await otherContext.newPage();
    const a = await session(page, f);
    const b = await session(otherPage, f);
    const dataA = hike(f, { passagePoints: [`Point A1 ${f.token}`, `Point A2 ${f.token}`] });
    const dataB = hike(f, { passagePoints: [`Point B1 ${f.token}`, `Point B2 ${f.token}`] });
    const savedA = await register(page, f, a, dataA);
    const savedB = await register(otherPage, f, b, dataB);
    for (const reload of [false, true]) {
      for (const [tab, own, foreign] of [[page, savedA, savedB], [otherPage, savedB, savedA]]) {
        await assertList(tab, [own], reload);
        expect(await liveList(tab)).toEqual([own]);
        for (const text of [foreign.destination, foreign.route, ...foreign.passagePoints]) {
          await expect(tab.getByText(text, { exact: true })).toHaveCount(0);
        }
      }
    }
    expect(await storedDtos(a.owner)).toEqual([savedA]);
    expect(await storedDtos(b.owner)).toEqual([savedB]);
    expect(await matchingMail(f.api, a.owner.email, savedB.destination)).toEqual([]);
    expect(await matchingMail(f.api, b.owner.email, savedA.destination)).toEqual([]);
  } finally { await otherContext.close(); }
});

// S17 — Authorization must be enforced at the server, not just by hidden navigation.
for (const role of ['HIKER', 'EMPLOYEE', 'WARDEN', 'VISITOR']) {
  test(`S17: ${role} registration and list authorization`, async ({ page, scenario: f }) => {
    if (role === 'HIKER') {
      const t = await session(page, f);
      await expect(page.getByRole('link', { name: 'My hikes', exact: true })).toBeVisible();
      expect(await load(page)).toEqual([]);
      const saved = await register(page, f, t, hike(f, custom(f)));
      await persist(page, t, [saved]);
      return;
    }
    const owner = await user(f);
    const privateHike = await seed(owner, hike(f, custom(f)));
    const before = await stored(owner);
    const attempted = hike(f, { ...custom(f), ...interval(addDays(f.day, 1)) });
    expect(await subjectMail(f.api, attempted.destination)).toEqual([]);
    const staff = role === 'VISITOR' ? null : await user(f, role);
    const staffBefore = staff ? await stored(staff) : [];
    const mailBefore = await Promise.all(f.emails.map((email) => addressedMail(f.api, email)));
    const navbar = page.getByRole('banner');
    const hikesLink = page.getByRole('link', { name: 'My hikes', exact: true });
    if (staff) {
      await login(page, staff);
      await expect(page.getByRole('heading', { name: 'Slots & tables', exact: true })).toBeVisible();
      await expect(button(navbar, 'Log out')).toBeVisible();
    } else {
      await page.goto('/');
      await expect(navbar.getByRole('link', { name: 'Log in', exact: true })).toBeVisible();
    }
    await expect(hikesLink).toHaveCount(0);
    await page.goto('/hikes');
    await expect(page).toHaveURL(staff ? /\/slots(?:[/?#]|$)/ : /\/login(?:[/?#]|$)/);
    await expect(page.getByRole('heading', { name: staff ? 'Slots & tables' : 'Log in', exact: true })).toBeVisible();
    if (staff) await expect(button(navbar, 'Log out')).toBeVisible();
    else await expect(page.getByText('Log in to see your hikes.', { exact: true })).toBeVisible();
    await expect(hikesLink).toHaveCount(0);
    await expect(button(page, 'Register a hike')).toHaveCount(0);
    const forbiddenText = [privateHike.destination, privateHike.route, ...privateHike.passagePoints];
    for (const text of forbiddenText) await expect(page.getByText(text, { exact: true })).toHaveCount(0);
    const status = staff ? 403 : 401;
    const getResponse = await page.request.get(PATH);
    const postResponse = await page.request.post(PATH, { data: payload(attempted) });
    for (const response of [getResponse, postResponse]) {
      const text = await response.text();
      expect(response.status(), text).toBe(status);
      for (const secret of forbiddenText) expect(text).not.toContain(secret);
    }
    expect(await stored(owner)).toEqual(before);
    if (staff) expect(await stored(staff)).toEqual(staffBefore);
    expect(await sql('SELECT id FROM hike WHERE destination = $1', [attempted.destination])).toEqual([]);
    expect(await subjectMail(f.api, attempted.destination)).toEqual([]);
    expect(await Promise.all(f.emails.map((email) => addressedMail(f.api, email)))).toEqual(mailBefore);
  });
}
