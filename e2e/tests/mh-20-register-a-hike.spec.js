// Acceptance source: docs/e2e-definitions/MH-20-register-a-hike-e2e-scenarios.md (MH-203).
// Real browser, API, PostgreSQL and Mailpit. S7's exact server current-minute
// boundary is covered by server/test/usecases/registerHike.test.js with an injected clock.
// The browser current-minute variant uses a future civil day; it does not freeze the server.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { expect, test as base, devices } from '@playwright/test';
const e2eUrl = process.env.E2E_DATABASE_URL;
const envFile = new URL('../../server/.env', import.meta.url);
const developmentUrls = [process.env.DATABASE_URL === e2eUrl ? undefined : process.env.DATABASE_URL,
  existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')).DATABASE_URL : undefined].filter(Boolean);
if (e2eUrl)
  process.env.DATABASE_URL = e2eUrl;
const { config } = await import('../../server/src/config.js');
const { clock } = await import('../../server/src/clock.js');
const { all, get, run, inTransaction, close } = await import('../../server/src/dao/db.js');
const users = await import('../../server/src/dao/users.js');
const hikes = await import('../../server/src/dao/hikes.js');
const { hash } = await import('../../server/src/passwordHasher.js');
const ZONE = config.hutTimeZone;
const MAILPIT = process.env.MAILPIT_URL?.replace(/\/+$/, '');
const PASSWORD = 'quota-e2e-mh20';
const HUT = 'Rifugio Alpe Lunga';
const HUT_LABEL = `${HUT} · 2.450 m`;
const PAST = 'The departure cannot be in the past.';
const RETURN = 'The return must be after the departure.';
const TEMPLATE_A = { destination: 'Passo Alpe Lunga', route: 'Ridge path, then down the south valley', passagePoints: ['Colle Basso', 'Pian dei Fiori'] };
const TEMPLATE_B = { destination: 'Cima Rossa', route: 'Normal route, same way back', passagePoints: ['Bivacco Nord'] };
const today = clock.today(ZONE);
const addDays = (day, offset) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const day = addDays(today, 7);
const instant = (local) => clock.at(local.slice(0, 10), local.slice(11), ZONE);
const dayName = (date) => {
  const d = new Date(`${date}T12:00:00Z`);
  return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]} ${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]}`;
};
const displayMoment = (s) => `${dayName(s.slice(0, 10))} · ${s.slice(11)}`;
const emailMoment = (s) => `${new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${s.slice(0, 10)}T12:00:00Z`))}, ${s.slice(11)}`;
const subject = (destination) => `Your hike is registered: ${destination}`;
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const dialog = (page) => page.getByRole('dialog', { name: 'Register a hike', exact: true });
// Required route labels contain an aria-hidden asterisk. Use their accessible names.
// Password, native date inputs and time selects still need label-based locators.
const field = (scope, name) => ['Start', 'Destination', 'Route'].includes(name)
  ? scope.getByRole('textbox', { name, exact: true })
  : scope.getByLabel(name, { exact: true });
const pointFields = (scope) => scope.getByRole('textbox', { name: /^Passage point \d+$/ });
const list = (page) => page.getByRole('list', { name: 'Your hikes', exact: true });
const cards = (page) => list(page).locator(':scope > li');
const card = (page, h) => list(page).getByRole('listitem', { name: `Hike to ${h.destination}`, exact: true });
const postResponse = (page) => page.waitForResponse(r => new URL(r.url()).pathname === '/api/hikes' && r.request().method() === 'POST');
const status = async (response, expected) => expect(response.status(), await response.text()).toBe(expected);
const snapshot = (id) => all('SELECT * FROM hike WHERE hiker_id = $1 ORDER BY departure_at, id', [id]);
const apiList = async (api) => { const r = await api.get('/api/hikes'); await status(r, 200); return r.json(); };
const interval = (from, to, d = day, end = d) => ({ departureAt: `${d}T${from}`, returnAt: `${end}T${to}` });
const draft = (f, name = 'Summit', overrides = {}) => ({ start: null, destination: `${name} ${f.token}`, route: `Ridge trail ${f.token}`, passagePoints: [], ...interval('09:00', '13:00'), ...overrides });
const body = ({ start, ...h }) => start === null ? h : { start, ...h };

async function searchMail(api, query) {
  const found = [];
  for (let start = 0;; start += 100) {
    const r = await api.get(`${MAILPIT}/api/v1/search`, { params: { query, start, limit: 100 } });
    await status(r, 200);
    const data = await r.json();
    found.push(...data.messages);
    if (data.messages.length < 100 || found.length >= data.total)
      return found;
  }
}
const mailFor = async (f, owner, destination) => (await searchMail(f.api, `to:"${owner.email}"`)).filter(m => m.Subject === subject(destination));
const mailBySubject = async (f, destination) => (await searchMail(f.api, `subject:"${subject(destination)}"`)).filter(m => m.Subject === subject(destination));
const noMail = async (f, owner, destination) => expect(await mailFor(f, owner, destination)).toEqual([]);
const test = base.extend({
  scenario: async ({ browser, baseURL, request }, use) => {
    const f = { browser, baseURL, api: request, token: randomUUID().replaceAll('-', '').slice(0, 16), ids: [], emails: [], contexts: [], denied: [] };
    try {
      await use(f);
    }
    finally {
      // Closing owned browser contexts first stops requests before removing their rows.
      try {
        await Promise.all(f.contexts.map(c => c.close()));
      }
      finally {
        try {
          await inTransaction(async () => {
            await run('DELETE FROM hike WHERE hiker_id = ANY($1::int[])', [f.ids]);
            // A denied POST must not create data even for another owner. Its unique
            // destination is fixture-owned and safe to remove if a defect creates it.
            await run('DELETE FROM hike WHERE destination = ANY($1::text[])', [f.denied]);
            await run('DELETE FROM app_user WHERE id = ANY($1::int[])', [f.ids]);
          });
        }
        finally {
          const captured = (await Promise.all([
            ...f.emails.map(email => searchMail(f.api, `to:"${email}"`)),
            ...f.denied.map(destination => mailBySubject(f, destination)),
          ])).flat();
          const IDs = [...new Set(captured.map(m => m.ID))];
          // Mailpit treats an empty IDs array as deletion of the entire inbox.
          if (IDs.length) {
            const removed = await f.api.delete(`${MAILPIT}/api/v1/messages`, { data: { IDs } });
            expect(removed.ok(), await removed.text()).toBeTruthy();
          }
        }
      }
    }
  },
});
test.beforeAll(async ({ request }) => {
  expect(e2eUrl, 'Set E2E_DATABASE_URL to a dedicated migrated database').toBeTruthy();
  expect(config.databaseUrlVariable).toBe('DATABASE_URL');
  expect(config.databaseUrl).toBe(e2eUrl);
  const identity = url => { const u = new URL(url); return `${u.hostname.toLowerCase()}:${u.port || '5432'}${decodeURIComponent(u.pathname)}`; };
  expect(new URL(e2eUrl).pathname).not.toBe('/mountain_hut');
  for (const url of developmentUrls)
    expect(identity(e2eUrl), 'Do not use the development database').not.toBe(identity(url));
  expect(await get("SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name='hike' AND column_name='start_point'")).not.toBeNull();
  expect(await get("SELECT 1 FROM pg_constraint WHERE conrelid='hike'::regclass AND conname='hike_no_overlap'")).not.toBeNull();
  expect(MAILPIT, 'Mailpit is required').toBeTruthy();
  expect(config.mail.host, 'Configure SMTP to the dedicated Mailpit').toBeTruthy();
  expect(process.env.VITE_HUT_TIME_ZONE ?? 'Europe/Rome').toBe(ZONE);
  await status(await request.get(`${MAILPIT}/api/v1/info`), 200);
});
test.afterAll(async () => { await close(); });

async function account(f, role = 'HIKER') {
  const email = `e2e-mh20-${randomUUID()}@example.com`;
  f.emails.push(email);
  const user = await users.insert({ firstName: 'E2E', lastName: 'Hiker test', email, phone: null, role, passwordHash: await hash(PASSWORD) });
  expect(user).not.toBeNull();
  f.ids.push(user.id);
  return user;
}

async function session(f, role = 'HIKER', phone = false) {
  const context = await f.browser.newContext({ ...(phone ? devices['Pixel 7'] : {}), baseURL: f.baseURL, timezoneId: ZONE, locale: 'en-GB' });
  f.contexts.push(context);
  const page = await context.newPage();
  const posts = [];
  page.on('request', r => { if (new URL(r.url()).pathname === '/api/hikes' && r.method() === 'POST')
    posts.push(r.postDataJSON()); });
  if (!role)
    return { page, api: context.request, posts, owner: null };
  const owner = await account(f, role);
  await page.goto('/login');
  await field(page, 'Email').fill(owner.email);
  await field(page, 'Password').fill(PASSWORD);
  await button(page, 'Log in').click();
  await expect(page).toHaveURL(role === 'HIKER' ? /\/book(?:\?.*)?$/ : /\/slots$/);
  return { page, api: context.request, posts, owner };
}

async function openHikes(s, { reload = false } = {}) {
  await (reload ? s.page.reload() : s.page.goto('/hikes'));
  await expect(s.page.getByRole('heading', { name: 'My hikes', exact: true })).toBeVisible();
  await expect(button(s.page, 'Register a hike')).toBeVisible();
}

async function setup(f, phone = false) {
  const s = await session(f, 'HIKER', phone);
  await openHikes(s);
  await expect(s.page.getByRole('heading', { name: 'No registered hikes' })).toBeVisible();
  return s;
}

async function openForm(s) {
  await button(s.page, 'Register a hike').click();
  const d = dialog(s.page);
  await expect(d).toBeVisible();
  return d;
}

async function pickTime(s, d, label, time) {
  await button(d, `${label}, time`).click();
  const picker = s.page.getByRole('dialog', { name: `Choose ${label.toLowerCase()} time`, exact: true });
  await field(picker, `${label} hour`).selectOption(time.slice(0, 2));
  await field(picker, `${label} minute`).selectOption(time.slice(3));
  await button(picker, 'Done').click();
  await expect(picker).toBeHidden();
  await expect(button(d, `${label}, time`)).toHaveText(time);
}

async function setMoment(s, d, label, value, missing = '') {
  if (missing !== 'day')
    await field(d, `${label}, day`).fill(value.slice(0, 10));
  if (missing !== 'time')
    await pickTime(s, d, label, value.slice(11));
}

async function setTimes(s, d, h) {
  await setMoment(s, d, 'Departure', h.departureAt);
  await setMoment(s, d, 'Expected return', h.returnAt);
}

async function addPoint(d, value) {
  await button(d, 'Add a passage point').click();
  if (value !== '')
    await pointFields(d).last().fill(value);
}

async function fillDraft(s, d, h, missing = '') {
  await field(d, 'Start').fill(missing === 'Start' ? '' : h.start ?? HUT_LABEL);
  await field(d, 'Destination').fill(missing === 'Destination' ? '' : h.destination);
  await field(d, 'Route').fill(missing === 'Route' ? '   ' : h.route);
  for (const p of h.passagePoints)
    await addPoint(d, p);
  await setMoment(s, d, 'Departure', h.departureAt, missing.startsWith('Departure ') ? missing.split(' ')[1] : '');
  await setMoment(s, d, 'Expected return', h.returnAt, missing.startsWith('Return ') ? missing.split(' ')[1] : '');
}

async function assertDraft(d, h, missing = '') {
  for (const [label, value] of [['Start', h.start ?? HUT_LABEL], ['Destination', h.destination], ['Route', h.route]]) {
    await expect(field(d, label)).toHaveValue(missing === label ? (label === 'Route' ? '   ' : '') : value);
  }
  await expect(pointFields(d)).toHaveCount(h.passagePoints.length);
  for (const [i, p] of h.passagePoints.entries())
    await expect(pointFields(d).nth(i)).toHaveValue(p);
  for (const [label, key, value] of [['Departure', 'Departure', h.departureAt], ['Expected return', 'Return', h.returnAt]]) {
    await expect(field(d, `${label}, day`)).toHaveValue(missing === `${key} day` ? '' : value.slice(0, 10));
    await expect(button(d, `${label}, time`)).toHaveText(missing === `${key} time` ? '–:–' : value.slice(11));
  }
}

async function assertEmptyForm(d) {
  await expect(field(d, 'Start')).toHaveValue(HUT_LABEL);
  await expect(field(d, 'Destination')).toHaveValue('');
  await expect(field(d, 'Route')).toHaveValue('');
  await expect(pointFields(d)).toHaveCount(0);
  for (const label of ['Departure', 'Expected return']) {
    await expect(field(d, `${label}, day`)).toHaveValue('');
    await expect(button(d, `${label}, time`)).toHaveText('–:–');
  }
  await expect(d.getByRole('radio', { checked: true })).toHaveCount(0);
}

async function chooseTemplate(d, template) {
  const option = d.getByRole('radio').filter({ hasText: template.destination });
  await option.click();
  await expect(option).toHaveAttribute('aria-checked', 'true');
  await expect(field(d, 'Destination')).toHaveValue(template.destination);
  await expect(field(d, 'Route')).toHaveValue(template.route);
  await expect(pointFields(d)).toHaveCount(template.passagePoints.length);
  for (const [i, p] of template.passagePoints.entries())
    await expect(pointFields(d).nth(i)).toHaveValue(p);
}

async function seed(owner, h) {
  const row = await hikes.insert({ ...h, hikerId: owner.id, departureAt: instant(h.departureAt), returnAt: instant(h.returnAt) });
  expect(row).not.toBeNull();
  return { ...h, id: row.id };
}

async function assertStored(owner, saved) {
  const row = await get('SELECT * FROM hike WHERE id=$1', [saved.id]);
  expect(row).toMatchObject({ hiker_id: owner.id, start_point: saved.start, destination: saved.destination, route: saved.route, passage_points: saved.passagePoints, departure_at: instant(saved.departureAt), return_at: instant(saved.returnAt) });
}

async function save(s, d, h) {
  const before = s.posts.length;
  const [r] = await Promise.all([postResponse(s.page), button(d, 'Register hike').click()]);
  await status(r, 201);
  expect(s.posts.slice(before)).toEqual([body(h)]);
  const saved = await r.json();
  expect(saved).toMatchObject({ ...h, id: expect.any(Number) });
  await expect(d).toBeHidden();
  await expect(s.page.getByText(`Your hike to ${h.destination} is registered. We emailed the confirmation to ${s.owner.email}.`, { exact: true })).toBeVisible();
  await assertStored(s.owner, saved);
  expect((await apiList(s.api)).find(x => x.id === saved.id)).toEqual(saved);
  return saved;
}

async function assertCard(s, h, state = 'expand') {
  const c = card(s.page, h);
  await expect(c).toBeVisible();
  await expect(c.getByRole('heading', { name: h.destination, exact: true })).toBeVisible();
  await expect(c.getByText(h.route, { exact: true })).toBeVisible();
  await expect(c.locator('dt').filter({ hasText: /^Departure$/ }).locator('xpath=following-sibling::dd')).toHaveText(displayMoment(h.departureAt));
  await expect(c.locator('dt').filter({ hasText: /^Return$/ }).locator('xpath=following-sibling::dd')).toHaveText(displayMoment(h.returnAt));
  const planned = c.getByRole('list', { name: 'Planned route', exact: true });
  const endpoints = planned.locator(':scope > li');
  await expect(endpoints.first().getByText(h.start ?? HUT, { exact: true })).toBeVisible();
  await expect(endpoints.first().getByText('Starting point', { exact: true })).toBeVisible();
  await expect(endpoints.last().getByText(h.destination, { exact: true })).toBeVisible();
  await expect(endpoints.last().getByText('Destination', { exact: true })).toBeVisible();
  const n = h.passagePoints.length;
  const toggle = c.getByRole('button', { name: /^(Show|Hide) \d+ passage points?$/ });
  if (!n) {
    await expect(toggle).toHaveCount(0);
    await expect(endpoints).toHaveCount(2);
    return;
  }
  await expect(endpoints).toHaveCount(3);
  const points = c.locator('ol[aria-label="Passage points"]');
  const suffix = `${n} passage ${n === 1 ? 'point' : 'points'}`;
  if (state === 'collapsed') {
    await expect(toggle).toHaveText(`Show ${suffix}`);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(points).toBeHidden();
    return;
  }
  if (state === 'open')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  else if (await toggle.getAttribute('aria-expanded') === 'false')
    await toggle.click();
  await expect(toggle).toHaveText(`Hide ${suffix}`);
  await expect(points).toBeVisible();
  await expect(points.locator(':scope > li')).toHaveText(h.passagePoints);
}

async function assertOrder(s, expected) {
  await expect(cards(s.page)).toHaveCount(expected.length);
  await expect(cards(s.page).locator('h3')).toHaveText(expected.map(h => h.destination));
}

async function reloadAndCheck(s, expected) {
  await openHikes(s, { reload: true });
  await assertOrder(s, expected);
  for (const h of expected)
    await assertCard(s, h);
}

async function unchanged(f, s, before, h) {
  expect(await snapshot(s.owner.id)).toEqual(before);
  const actual = await apiList(s.api);
  expect(actual.map(x => x.id)).toEqual(before.map(x => x.id));
  await noMail(f, s.owner, h.destination);
}

async function rejectLocal(f, s, d, h, message, missing = '') {
  const before = await snapshot(s.owner.id);
  const count = s.posts.length;
  await button(d, 'Register hike').click();
  await expect(d.getByText(message, { exact: true })).toBeVisible();
  await expect(d.getByText('Nothing has been saved.', { exact: true })).toBeVisible();
  await assertDraft(d, h, missing);
  expect(s.posts).toHaveLength(count);
  await unchanged(f, s, before, h);
}

async function assertMail(f, s, h) {
  let found;
  await expect.poll(async () => { found = await mailFor(f, s.owner, h.destination); return found.length; }, { timeout: 10000 }).toBe(1);
  const r = await f.api.get(`${MAILPIT}/api/v1/message/${found[0].ID}`);
  await status(r, 200);
  const m = await r.json();
  expect(m.Subject).toBe(subject(h.destination));
  expect(m.To.map(x => x.Address)).toContain(s.owner.email);
  for (const line of [`Start: ${h.start ?? HUT}`, `Destination: ${h.destination}`, `Route: ${h.route}`, `Departure: ${emailMoment(h.departureAt)}`, `Expected return: ${emailMoment(h.returnAt)}`])
    expect(m.Text).toContain(line);
  if (h.passagePoints.length)
    expect(m.Text.replaceAll('\r\n', '\n')).toContain(`Passage points, in order:\n${h.passagePoints.map(p => `- ${p}`).join('\n')}`);
  else
    expect(m.Text).not.toContain('Passage points');
}

// S1 — registration does not require a meal reservation.

test('S1 — manual hike from the hut persists', async ({ scenario: f }) => {
  const s = await setup(f);
  expect(await get('SELECT 1 FROM booking WHERE hiker_id=$1', [s.owner.id])).toBeNull();
  const h = draft(f);
  const d = await openForm(s);
  await assertEmptyForm(d);
  await fillDraft(s, d, h);
  await expect(d.getByRole('radio', { checked: true })).toHaveCount(0);
  const saved = await save(s, d, h);
  await assertCard(s, saved);
  await reloadAndCheck(s, [saved]);
});

for (const nextDay of [false, true]) {
  test(`S2 — custom start and ordered points (${nextDay ? 'next day, phone' : 'same day'})`, async ({ scenario: f }) => {
    const s = await setup(f, nextDay);
    const h = draft(f, 'Custom summit', { start: `Trailhead ${f.token}`, passagePoints: ['Bridge', 'Ridge'], ...interval('09:00', '13:00', day, nextDay ? addDays(day, 1) : day) });
    const d = await openForm(s);
    await fillDraft(s, d, h);
    const saved = await save(s, d, h);
    await assertCard(s, saved, 'open');
    await reloadAndCheck(s, [saved]);
  });
}

test('S3 — selecting a predefined hike fills only the draft', async ({ scenario: f }) => {
  const s = await setup(f);
  const d = await openForm(s);
  await chooseTemplate(d, TEMPLATE_A);
  for (const label of ['Departure', 'Expected return']) {
    await expect(field(d, `${label}, day`)).toHaveValue('');
    await expect(button(d, `${label}, time`)).toHaveText('–:–');
  }
  expect(s.posts).toEqual([]);
  expect(await snapshot(s.owner.id)).toEqual([]);
  const h = draft(f, 'Template', TEMPLATE_A);
  await setTimes(s, d, h);
  const saved = await save(s, d, h);
  await reloadAndCheck(s, [saved]);
});

for (const switching of [false, true]) {
  test(`S4 — ${switching ? 'switching' : 'customizing'} a template preserves independent values`, async ({ scenario: f }) => {
    const s = await setup(f);
    const d = await openForm(s);
    await chooseTemplate(d, TEMPLATE_A);
    const h = draft(f, 'Custom template', { start: 'Other trailhead', passagePoints: ['Edited point', TEMPLATE_A.passagePoints[1]] });
    await field(d, 'Start').fill(h.start);
    await setTimes(s, d, h);
    await field(d, 'Destination').fill(h.destination);
    await field(d, 'Route').fill(h.route);
    await pointFields(d).first().fill(h.passagePoints[0]);
    const expected = switching ? { ...h, ...TEMPLATE_B } : h;
    if (switching)
      await chooseTemplate(d, TEMPLATE_B);
    await assertDraft(d, expected);
    expect(s.posts).toEqual([]);
    const saved = await save(s, d, expected);
    await reloadAndCheck(s, [saved]);
    await chooseTemplate(await openForm(s), TEMPLATE_A);
  });
}

for (const pointer of [true, false]) {
  test(`S5 — ${pointer ? 'pointer' : 'keyboard'} reorders passage points`, async ({ scenario: f }) => {
    const s = await setup(f);
    const h = draft(f, 'Ordered route', { passagePoints: pointer ? ['A', 'B', 'C', 'D', 'E', 'F', 'G'] : ['A', 'B', 'C', 'D'] });
    const d = await openForm(s);
    await fillDraft(s, d, h);
    await pointFields(d).nth(1).fill(' B revised ');
    await button(d, 'Remove C').click();
    await addPoint(d, '');
    const handle = button(d, 'Move D');
    if (pointer) {
      // A, B and D fit in the scrollable desktop list when its top is visible.
      await pointFields(d).first().scrollIntoViewIfNeeded();
      await handle.scrollIntoViewIfNeeded();
      const a = await pointFields(d).first().boundingBox();
      const b = await handle.boundingBox();
      expect(a).not.toBeNull();
      expect(b).not.toBeNull();
      await s.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await s.page.mouse.down();
      try {
        await s.page.mouse.move(b.x + b.width / 2, a.y + 4, { steps: 12 });
      }
      finally {
        await s.page.mouse.up();
      }
    }
    else {
      await handle.press('ArrowUp');
      await handle.press('ArrowUp');
    }
    const ordered = ['D', 'A', ' B revised ', ...(pointer ? ['E', 'F', 'G'] : []), ''];
    for (const [i, p] of ordered.entries())
      await expect(pointFields(d).nth(i)).toHaveValue(p);
    await expect(field(d, 'Start')).toHaveValue(HUT_LABEL);
    await expect(field(d, 'Destination')).toHaveValue(h.destination);
    if (pointer)
      await pointFields(d).last().scrollIntoViewIfNeeded();
    const saved = await save(s, d, { ...h, passagePoints: ordered.map(p => p.trim()).filter(Boolean) });
    await reloadAndCheck(s, [saved]);
  });
}

for (const [missing, message] of [['Start', 'Enter a starting point.'], ['Destination', 'Enter a destination.'], ['Route', 'Describe your route.'], ['Departure day', 'Choose the departure day and time.'], ['Departure time', 'Choose the departure day and time.'], ['Return day', 'Choose the return day and time.'], ['Return time', 'Choose the return day and time.']]) {
  test(`S6 — missing ${missing} is rejected and corrected`, async ({ scenario: f }) => {
    const s = await setup(f);
    const h = draft(f, 'Required', { passagePoints: ['Bridge'] });
    const d = await openForm(s);
    await fillDraft(s, d, h, missing);
    await rejectLocal(f, s, d, h, message, missing);
    if (['Start', 'Destination', 'Route'].includes(missing))
      await field(d, missing).fill(missing === 'Start' ? HUT_LABEL : h[missing.toLowerCase()]);
    else {
      const dep = missing.startsWith('Departure');
      await setMoment(s, d, dep ? 'Departure' : 'Expected return', dep ? h.departureAt : h.returnAt);
    }
    const saved = await save(s, d, h);
    await reloadAndCheck(s, [saved]);
  });
}

for (const variant of ['past day', 'earlier time', 'stale browser', 'current browser minute']) {
  test(`S7 — ${variant}`, async ({ scenario: f }) => {
    const s = await setup(f);
    const stale = variant === 'stale browser';
    const current = variant === 'current browser minute';
    const reference = stale ? addDays(clock.today(ZONE), -2) : day;
    await s.page.clock.setFixedTime(clock.at(reference, '12:30:45', ZONE));
    const bad = stale ? addDays(reference, 1) : variant === 'past day' ? addDays(reference, -1) : reference;
    const h = draft(f, 'Time boundary', { departureAt: `${bad}T${variant === 'earlier time' ? '12:25' : '12:30'}`, returnAt: `${addDays(day, 1)}T17:00` });
    const d = await openForm(s);
    await fillDraft(s, d, h);
    if (current) {
      const saved = await save(s, d, h);
      await reloadAndCheck(s, [saved]);
      return;
    }
    if (stale) {
      const before = await snapshot(s.owner.id);
      const [r] = await Promise.all([postResponse(s.page), button(d, 'Register hike').click()]);
      await status(r, 400);
      expect(await r.json()).toMatchObject({ code: 'DEPARTURE_IN_PAST' });
      expect(s.posts).toEqual([body(h)]);
      await expect(d.getByText(PAST, { exact: true })).toBeVisible();
      await assertDraft(d, h);
      await unchanged(f, s, before, h);
    }
    else
      await rejectLocal(f, s, d, h, PAST);
    const corrected = { ...h, departureAt: `${day}T13:00` };
    await setMoment(s, d, 'Departure', corrected.departureAt);
    const saved = await save(s, d, corrected);
    await reloadAndCheck(s, [saved]);
  });
}

for (const variant of ['earlier time', 'earlier date', 'equal']) {
  test(`S8 — return ${variant} is refused and corrected`, async ({ scenario: f }) => {
    const s = await setup(f);
    const h = draft(f, 'Return boundary', { returnAt: variant === 'earlier date' ? `${addDays(day, -1)}T13:00` : `${day}T${variant === 'equal' ? '09:00' : '08:00'}` });
    const d = await openForm(s);
    await fillDraft(s, d, h);
    await rejectLocal(f, s, d, h, RETURN);
    const corrected = { ...h, returnAt: `${variant === 'earlier date' ? addDays(day, 1) : day}T15:00` };
    await setMoment(s, d, 'Expected return', corrected.returnAt);
    const saved = await save(s, d, corrected);
    await reloadAndCheck(s, [saved]);
  });
}

for (const [from, to] of [['12:00', '15:00'], ['10:00', '11:00'], ['09:00', '13:00'], ['07:00', '10:00'], ['07:00', '15:00']]) {
  test(`S9 — overlap ${from}–${to} returns real 409 and can be corrected`, async ({ scenario: f }) => {
    const s = await setup(f);
    const original = await seed(s.owner, draft(f, 'Existing'));
    await openHikes(s, { reload: true });
    const before = await snapshot(s.owner.id);
    const h = draft(f, 'Overlap', interval(from, to));
    const d = await openForm(s);
    await fillDraft(s, d, h);
    const [r] = await Promise.all([postResponse(s.page), button(d, 'Register hike').click()]);
    await status(r, 409);
    expect(await r.json()).toMatchObject({ code: 'HIKE_OVERLAP', details: { hike: { destination: original.destination, departureAt: original.departureAt, returnAt: original.returnAt } } });
    expect(s.posts).toEqual([body(h)]);
    const alert = d.getByRole('alert');
    await expect(alert).toContainText(original.destination);
    await expect(alert).toContainText('09:00 – 13:00');
    await assertDraft(d, h);
    await unchanged(f, s, before, h);
    const corrected = { ...h, ...interval('14:00', '16:00') };
    await setTimes(s, d, corrected);
    const saved = await save(s, d, corrected);
    await reloadAndCheck(s, [original, saved]);
  });
}

for (const [from, to, offset] of [['12:00', '14:00', 0], ['11:00', '13:00', 0], ['07:00', '09:00', 0], ['09:00', '11:00', 1]]) {
  test(`S10 — accepts ${from}–${to}, day offset ${offset}`, async ({ scenario: f }) => {
    const s = await setup(f);
    const original = await seed(s.owner, draft(f, 'First', interval('09:00', '11:00')));
    await openHikes(s, { reload: true });
    const h = draft(f, 'Second', interval(from, to, addDays(day, offset)));
    const d = await openForm(s);
    await fillDraft(s, d, h);
    const saved = await save(s, d, h);
    await reloadAndCheck(s, [original, saved].sort((a, b) => a.departureAt.localeCompare(b.departureAt)));
  });
}

for (const predefined of [false, true]) {
  test(`S11 — closing a ${predefined ? 'predefined' : 'manual'} draft saves nothing`, async ({ scenario: f }) => {
    const s = await setup(f);
    const original = await seed(s.owner, draft(f, 'Existing'));
    await openHikes(s, { reload: true });
    const before = await snapshot(s.owner.id);
    const h = draft(f, 'Discarded');
    const d = await openForm(s);
    if (predefined) {
      await chooseTemplate(d, TEMPLATE_A);
      await field(d, 'Destination').fill(h.destination);
    }
    else
      await fillDraft(s, d, h);
    await button(d, 'Close').click();
    await expect(d).toBeHidden();
    expect(s.posts).toEqual([]);
    await unchanged(f, s, before, h);
    await reloadAndCheck(s, [original]);
    await assertEmptyForm(await openForm(s));
  });
}

test('S12 — text fields enforce and persist exact limits', async ({ scenario: f }) => {
  const s = await setup(f);
  const h = draft(f, 'Limits', { start: 's'.repeat(99) + 'S', destination: f.token.padEnd(99, 'd') + 'D', route: 'r'.repeat(499) + 'R', passagePoints: ['p'.repeat(99) + 'P'] });
  const d = await openForm(s);
  await fillDraft(s, d, h);
  for (const [input, value] of [[field(d, 'Start'), h.start], [field(d, 'Destination'), h.destination], [field(d, 'Route'), h.route], [pointFields(d).first(), h.passagePoints[0]]]) {
    await input.press('End');
    await input.press('X');
    await expect(input).toHaveValue(value);
  }
  await expect(d.getByText('500 / 500', { exact: true })).toBeVisible();
  const saved = await save(s, d, h);
  await reloadAndCheck(s, [saved]);
});

test('S12 — 100 passage points disable the add action', async ({ scenario: f }) => {
  test.setTimeout(180000);
  const s = await setup(f);
  const d = await openForm(s);
  const add = button(d, 'Add a passage point');
  for (let i = 0; i < 100; i++) {
    await add.click();
    await expect(pointFields(d)).toHaveCount(i + 1);
  }
  await expect(add).toBeDisabled();
  expect(s.posts).toEqual([]);
  expect(await snapshot(s.owner.id)).toEqual([]);
});

test('S13 — past and future hikes are ordered by departure, not insertion', async ({ scenario: f }) => {
  const s = await setup(f);
  const later = await seed(s.owner, draft(f, 'Later', interval('15:00', '17:00')));
  const earlier = await seed(s.owner, draft(f, 'Earlier', interval('09:00', '11:00')));
  const historical = await seed(s.owner, draft(f, 'Historical', interval('09:00', '12:00', addDays(today, -3))));
  await openHikes(s, { reload: true });
  await assertOrder(s, [historical, earlier, later]);
  for (const h of [historical, earlier, later])
    await assertCard(s, h);
  await reloadAndCheck(s, [historical, earlier, later]);
});

test('S14 — route toggles preserve data and newly registered points open', async ({ scenario: f }) => {
  const s = await setup(f);
  const fixtures = [];
  for (const [i, points] of [[], ['One'], ['First', 'Second', 'Third']].entries())
    fixtures.push(await seed(s.owner, draft(f, `Route ${i}`, { passagePoints: points, ...interval('09:00', '11:00', addDays(day, i)) })));
  const before = await snapshot(s.owner.id);
  await openHikes(s, { reload: true });
  for (const h of fixtures) {
    await assertCard(s, h, 'collapsed');
    if (h.passagePoints.length) {
      await assertCard(s, h);
      await card(s.page, h).getByRole('button', { name: /^Hide/ }).click();
      await assertCard(s, h, 'collapsed');
    }
  }
  await openHikes(s, { reload: true });
  await assertOrder(s, fixtures);
  for (const h of fixtures) {
    await assertCard(s, h, 'collapsed');
    await assertCard(s, h);
  }
  expect(await snapshot(s.owner.id)).toEqual(before);
  const h = draft(f, 'New route', { passagePoints: ['New point', 'Last point'], ...interval('09:00', '11:00', addDays(day, 3)) });
  const d = await openForm(s);
  await fillDraft(s, d, h);
  const saved = await save(s, d, h);
  await assertCard(s, saved, 'open');
});

for (const custom of [true, false]) {
  test(`S15 — confirmation email (${custom ? 'custom start with points' : 'hut without points'})`, async ({ scenario: f }) => {
    const s = await setup(f);
    const h = draft(f, 'Mail', custom ? { start: 'Other start', passagePoints: ['Bridge', 'Pass', 'Valley'] } : {});
    await noMail(f, s.owner, h.destination);
    const d = await openForm(s);
    await fillDraft(s, d, h);
    const saved = await save(s, d, h);
    await assertCard(s, saved);
    await assertMail(f, s, saved);
  });
}

test('S16 — separate hikers can use identical intervals and see only their own route', async ({ scenario: f }) => {
  const a = await setup(f);
  const b = await setup(f);
  const results = [];
  for (const [s, label] of [[a, 'Alpha'], [b, 'Bravo']]) {
    const h = draft(f, label, { route: `${label} route ${f.token}`, passagePoints: [`${label} point`] });
    const d = await openForm(s);
    await fillDraft(s, d, h);
    results.push(await save(s, d, h));
  }
  for (const [s, own, other] of [[a, results[0], results[1]], [b, results[1], results[0]]]) {
    await assertOrder(s, [own]);
    await assertCard(s, own);
    for (const text of [other.destination, other.route, ...other.passagePoints])
      await expect(s.page.getByText(text, { exact: true })).toHaveCount(0);
    await reloadAndCheck(s, [own]);
    expect(await apiList(s.api)).toEqual([own]);
    for (const text of [other.destination, other.route, ...other.passagePoints])
      await expect(s.page.getByText(text, { exact: true })).toHaveCount(0);
    await assertMail(f, s, own);
    await noMail(f, s.owner, other.destination);
  }
});

for (const [role, code] of [['HIKER', 201], ['EMPLOYEE', 403], ['WARDEN', 403], [null, 401]]) {
  test(`S17 — ${role ?? 'visitor'} access to hikes`, async ({ scenario: f }) => {
    const s = await session(f, role);
    if (!role)
      await s.page.goto('/');
    const nav = s.page.getByRole('link', { name: 'My hikes', exact: true });
    if (role === 'HIKER') {
      await expect(nav).toBeVisible();
      await nav.click();
      await expect(s.page).toHaveURL(/\/hikes$/);
      const h = draft(f, 'Authorized');
      const d = await openForm(s);
      await fillDraft(s, d, h);
      await save(s, d, h);
      return;
    }
    const owner = await account(f);
    const privateHike = await seed(owner, draft(f, 'Private', { passagePoints: [`Private point ${f.token}`] }));
    const before = await snapshot(owner.id);
    const h = draft(f, 'Denied');
    f.denied.push(h.destination);
    await expect(nav).toHaveCount(0);
    await s.page.goto('/hikes');
    await expect(s.page).toHaveURL(role ? /\/slots$/ : /\/login$/);
    await expect(button(s.page, 'Register a hike')).toHaveCount(0);
    for (const r of [await s.api.get('/api/hikes'), await s.api.post('/api/hikes', { data: body(h) })]) {
      await status(r, code);
      const content = await r.text();
      for (const text of [privateHike.destination, privateHike.route, ...privateHike.passagePoints])
        expect(content).not.toContain(text);
    }
    for (const text of [privateHike.destination, privateHike.route, ...privateHike.passagePoints])
      await expect(s.page.getByText(text, { exact: true })).toHaveCount(0);
    expect(await snapshot(owner.id)).toEqual(before);
    if (s.owner)
      expect(await snapshot(s.owner.id)).toEqual([]);
    expect(await get('SELECT 1 FROM hike WHERE destination=$1', [h.destination])).toBeNull();
    expect(await mailBySubject(f, h.destination)).toEqual([]);
  });
}




