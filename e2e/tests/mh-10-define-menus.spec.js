// Acceptance source: docs/e2e-definitions/MH-10-define-menus-e2e-scenarios.md on origin/qa.
// Staff menu management (S1–S12) and hiker and visitor reader coverage (S2, S13–S18).
// S10 exercises real stale-action rejection. The exact server boundary at T - 1 ms,
// T, and T + 1 ms uses an injected clock in server/test/usecases/slotMenuChanges.test.js.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { devices, expect, test as base } from '@playwright/test';

const developmentEnv = new URL('../../server/.env', import.meta.url);
const e2eUrl = process.env.E2E_DATABASE_URL;
const developmentUrls = [
  process.env.DATABASE_URL === e2eUrl ? undefined : process.env.DATABASE_URL,
  existsSync(developmentEnv) ? parseEnv(readFileSync(developmentEnv, 'utf8')).DATABASE_URL : undefined,
].filter(Boolean);
if (e2eUrl) process.env.DATABASE_URL = e2eUrl;

const { config } = await import('../../server/src/config.js');
const { clock } = await import('../../server/src/clock.js');
const { all, close, get, inTransaction, run } = await import('../../server/src/dao/db.js');
const bookings = await import('../../server/src/dao/bookings.js');
const slots = await import('../../server/src/dao/slots.js');
const tableSets = await import('../../server/src/dao/tableSets.js');
const users = await import('../../server/src/dao/users.js');
const { hash } = await import('../../server/src/passwordHasher.js');

const PASSWORD = 'quota-e2e-mh10';
const ZONE = config.hutTimeZone;
const MAILPIT = process.env.MAILPIT_URL?.replace(/\/+$/, '');
const NO_MENU = 'No menu yet. Hikers see only the time.';
const LOCKED_EMPTY = 'No menu. The slot has started, so it can no longer get one.';
const EMPTY_ERROR = 'Write the menu, or start from a previous one.';
const LENGTH_ERROR = 'The menu can be at most 2000 characters.';
const BOUNDARY = `${'a'.repeat(1998)}🍲Z`;
const addDays = (date, days) => {
  const noon = new Date(`${date}T12:00:00Z`);
  noon.setUTCDate(noon.getUTCDate() + days);
  return noon.toISOString().slice(0, 10);
};
const shortDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short',
});
const dayName = (date) => {
  const { weekday, day, month } = Object.fromEntries(shortDate.formatToParts(
    new Date(`${date}T12:00:00Z`),
  ).map(({ type, value }) => [type, value]));
  return `${weekday} ${day} ${month}`;
};
const timeRange = ({ startsAt, endsAt }) => `${startsAt} – ${endsAt}`;
const slotWhen = (meal) => `${dayName(meal.date)} · ${timeRange(meal)}`;
const slotLabel = (meal) => `${slotWhen(meal)} · ${meal.tableSetName}`;
const menuDto = ({ slotId, date, startsAt, endsAt }, menu) => ({ slotId, date, startsAt, endsAt, menu });
const menuPath = (meal) => `/api/staff/slots/${meal.slotId}/menu`;
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });
const textbox = (editor) => editor.getByRole('textbox', { name: 'Menu', exact: true });
const row = (page, meal) => page.getByRole('listitem').filter({
  has: page.getByText(timeRange(meal), { exact: true }),
}).filter({ hasText: meal.tableSetName });

const test = base.extend({
  confirmationMail: async ({ request }, use) => {
    const fixture = { recipient: null };
    try {
      await use(fixture);
    } finally {
      if (MAILPIT && fixture.recipient) {
        const search = await request.get(`${MAILPIT}/api/v1/search`, {
          params: { query: `to:"${fixture.recipient}"` },
        });
        expect(search.ok(), await search.text()).toBe(true);
        const { messages } = await search.json();
        const IDs = (messages ?? [])
          .filter(({ To, Subject }) => To?.length === 1 && To[0].Address === fixture.recipient
            && /^Your table is booked \(QUOTA-\d+\)$/.test(Subject))
          .map(({ ID }) => ID);
        // An empty ID list asks Mailpit to delete every message.
        if (IDs.length) {
          expect(IDs.every((id) => typeof id === 'string' && id.length > 0)).toBe(true);
          const removed = await request.delete(`${MAILPIT}/api/v1/messages`, { data: { IDs } });
          expect(removed.ok(), await removed.text()).toBe(true);
        }
      }
    }
  },
  scenario: async ({ browser, baseURL }, use) => {
    const f = {
      browser, baseURL, token: randomUUID().slice(0, 12), contexts: [],
      emails: [], userIds: [], slotIds: [], setIds: [],
    };
    try {
      f.date = await unusedDay(4, 13);
      await use(f);
    } finally {
      try {
        await Promise.all(f.contexts.map((context) => context.close()));
      } finally {
        await inTransaction(async () => {
          // The unique table set also captures a UI-created slot if the response was lost.
          const owned = await all(
            'SELECT id FROM slot WHERE id = ANY($1::int[]) OR table_set_id = ANY($2::int[])',
            [f.slotIds, f.setIds],
          );
          const ids = owned.map(({ id }) => id);
          await run('DELETE FROM booking WHERE slot_id = ANY($1::int[]) OR hiker_id = ANY($2::int[])', [ids, f.userIds]);
          await run('DELETE FROM slot WHERE id = ANY($1::int[])', [ids]);
          await run('DELETE FROM hut_table WHERE table_set_id = ANY($1::int[])', [f.setIds]);
          await run('DELETE FROM table_set WHERE id = ANY($1::int[])', [f.setIds]);
          await run('DELETE FROM app_user WHERE email = ANY($1::text[])', [f.emails]);
        });
      }
    }
  },
});

test.beforeAll(async () => {
  expect(e2eUrl, 'Set E2E_DATABASE_URL to a dedicated PostgreSQL database').toBeTruthy();
  expect(config.databaseUrlVariable).toBe('DATABASE_URL');
  expect(config.databaseUrl === e2eUrl, 'The fixture and server must use E2E_DATABASE_URL').toBe(true);
  const databaseName = (url) => decodeURIComponent(new URL(url).pathname.slice(1));
  const name = databaseName(e2eUrl);
  expect(name, 'The E2E URL must specify a database').toBeTruthy();
  expect(name, 'Do not use the default development database').not.toBe('mountain_hut');
  for (const url of developmentUrls) {
    expect(name, 'Do not use the configured development database').not.toBe(databaseName(url));
  }
  const schema = await get(`
    SELECT current_database() AS name,
      (SELECT COUNT(*)::int FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = 'slot'
         AND column_name IN ('menu', 'menu_saved_at')) AS "menuColumns",
      EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'slot_no_overlap'
        AND conrelid = to_regclass('slot')) AS "nonOverlappingSlots"
  `);
  expect(schema, 'The dedicated database must have the slot overlap and menu migrations').toEqual({
    name, menuColumns: 2, nonOverlappingSlots: true,
  });
});

test.afterAll(async () => { await close(); });

async function unusedDay(first, last) {
  const today = clock.today(ZONE);
  const dates = Array.from({ length: last - first + 1 }, (_, i) => addDays(today, first + i));
  const taken = await all('SELECT DISTINCT service_date::text AS day FROM slot WHERE service_date = ANY($1::date[])', [dates]);
  const used = new Set(taken.map(({ day }) => day));
  const date = dates.find((day) => !used.has(day));
  expect(date, `An unused service day between ${dates[0]} and ${dates.at(-1)}`).toBeTruthy();
  return date;
}

async function createTableSet(f) {
  const tableSetName = `MH-10 ${f.token} tables`;
  const tableSetId = await tableSets.insert({
    name: tableSetName,
    tables: [{ tableNumber: 1, capacity: 6 }, { tableNumber: 2, capacity: 4 }],
  });
  f.setIds.push(tableSetId);
  const { id: firstTableId } = await get(
    'SELECT id FROM hut_table WHERE table_set_id = $1 AND table_number = 1', [tableSetId],
  );
  return { tableSetId, tableSetName, firstTableId };
}

async function createSlot(f, {
  date = f.date, startsAt = '12:00', endsAt = '13:00', menu = null,
  savedAt = new Date(Date.UTC(2020, 0, 1, 0, f.slotIds.length)),
} = {}) {
  f.tableSet ??= await createTableSet(f);
  const created = await slots.insert({ serviceDate: date, startsAt, endsAt, tableSetId: f.tableSet.tableSetId });
  expect(created, `Create fixture slot ${date} ${startsAt}`).not.toBeNull();
  const { slotId } = created;
  f.slotIds.push(slotId);
  if (menu !== null) await run('UPDATE slot SET menu = $2, menu_saved_at = $3 WHERE id = $1', [slotId, menu, savedAt]);
  return { slotId, date, startsAt, endsAt, ...f.tableSet };
}

async function createAccount(f, role) {
  const email = `e2e-mh10-${randomUUID()}@example.com`;
  f.emails.push(email);
  const user = await users.insert({
    firstName: 'Menu', lastName: 'Fixture', email, phone: null, role, passwordHash: await hash(PASSWORD),
  });
  f.userIds.push(user.id);
  return user;
}

async function session(f, role, { phone = false, now } = {}) {
  const context = await f.browser.newContext({
    // Desktop inherits the project's context options. Only phone cases override emulation.
    ...(phone ? devices['Pixel 7'] : {}),
    baseURL: f.baseURL, timezoneId: ZONE, locale: 'en-GB',
  });
  f.contexts.push(context);
  const page = await context.newPage();
  if (now) await page.clock.setFixedTime(now);
  if (!role) return { page, api: context.request };
  const user = await createAccount(f, role);
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(user.email);
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill(PASSWORD);
  await button(page, 'Log in').click();
  await expect(page).toHaveURL(role === 'HIKER' ? /\/book$/ : /\/slots$/);
  return { page, api: context.request, user };
}

const staff = async (f, options) => (await session(f, 'EMPLOYEE', options)).page;

function responseFor(page, path, method = 'GET', matches = () => true) {
  return page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === path && response.request().method() === method && matches(url.searchParams);
  });
}

async function expectStatus(response, status) {
  expect(response.status(), `${response.url()} returned HTTP ${response.status()}`).toBe(status);
  return response;
}

async function chooseStaffDay(page, date) {
  await expect(page.getByRole('heading', { name: 'Slots & tables', exact: true })).toBeVisible();
  const [weekday, day, month] = dayName(date).split(' ');
  const choice = page.getByRole('radio', { name: new RegExp(`^${weekday} ${day} (?:${month}|no slots)(?: today)?$`) });
  await choice.click();
  await expect(choice).toHaveAttribute('aria-checked', 'true');
}

async function reloadDay(page, date) {
  const [response] = await Promise.all([responseFor(page, '/api/staff/slots'), page.reload()]);
  await expectStatus(response, 200);
  await chooseStaffDay(page, date);
}

async function openReader(page, meal) {
  await button(row(page, meal), 'Show menu').click();
  const reader = dialog(page, 'Menu');
  await expect(reader.getByText(slotLabel(meal), { exact: true })).toBeVisible();
  return reader;
}

async function openEditor(page, meal, editing = false) {
  if (editing) await button(await openReader(page, meal), 'Edit menu').click();
  else await button(row(page, meal), 'Write the menu').click();
  const editor = dialog(page, editing ? 'Edit the menu' : 'Write the menu');
  await expect(editor.getByText(slotLabel(meal), { exact: true })).toBeVisible();
  return editor;
}

async function assertMenu(api, meal, menu) {
  const response = await expectStatus(await api.get(`/api/slots/${meal.slotId}/menu`), 200);
  expect(await response.json()).toEqual(menuDto(meal, menu));
  const stored = await get('SELECT menu, menu_saved_at FROM slot WHERE id = $1', [meal.slotId]);
  expect(stored.menu).toBe(menu);
  if (menu === null) expect(stored.menu_saved_at).toBeNull();
  else expect(stored.menu_saved_at).toBeInstanceOf(Date);
}

async function saveMenu(page, editor, meal, menu) {
  const [response] = await Promise.all([
    responseFor(page, menuPath(meal), 'PUT'), button(editor, 'Save menu').click(),
  ]);
  await expectStatus(response, 200);
  expect(response.request().postDataJSON()).toEqual({ menu });
  expect(await response.json()).toEqual(menuDto(meal, menu));
  await expect(editor).toBeHidden();
  await assertNotice(page, meal, 'saved');
}

async function assertNotice(page, meal, action) {
  await expect(page.getByRole('status').filter({ hasText: `Menu ${action} for` }))
    .toContainText(`Menu ${action} for ${dayName(meal.date)}, ${timeRange(meal)}.`);
}

async function openDelete(page, meal) {
  const reader = await openReader(page, meal);
  await button(reader, 'Delete menu').click();
  await expect(reader.getByRole('alert')).toContainText('Delete the menu of this slot?');
  return reader;
}

async function deleteMenu(page, meal) {
  const reader = await openDelete(page, meal);
  const [response] = await Promise.all([
    responseFor(page, menuPath(meal), 'DELETE'), button(reader, 'Delete menu').click(),
  ]);
  await expectStatus(response, 204);
  await expect(reader).toBeHidden();
  await assertNotice(page, meal, 'deleted');
}

async function readPlain(page, meal, menu) {
  const reader = await openReader(page, meal);
  for (const line of menu.split('\n')) {
    await expect(reader.getByText(line, { exact: true })).toBeVisible();
  }
  await button(reader, 'Close').click();
}

async function assertEmpty(page, meal, locked = false) {
  const item = row(page, meal);
  await expect(item.getByText(locked ? LOCKED_EMPTY : NO_MENU, { exact: true })).toBeVisible();
  await expect(button(item, 'Show menu')).toHaveCount(0);
  if (locked) await expect(button(item, 'Write the menu')).toHaveCount(0);
  else await expect(button(item, 'Write the menu')).toBeVisible();
}

function formatted(token, { footer = true } = {}) {
  const title = `Dinner ${token}`;
  const note = 'From the kitchen';
  const main = `Polenta ${token}`;
  const nested = 'Forest mushrooms';
  const second = 'Pear tart';
  const last = footer ? 'Tea at the end' : null;
  const menu = [`**${title}**`, `*${note}*`, `- ${main}`, `  - ${nested}`, `- ${second}`, last]
    .filter(Boolean).join('\n');
  return { title, note, main, nested, second, last, menu };
}

async function assertFormatted(scope, sample, { editor = false } = {}) {
  const title = scope.locator(editor ? 'b' : 'strong').filter({ hasText: sample.title });
  const note = scope.locator(editor ? 'i' : 'em').filter({ hasText: sample.note });
  await expect(title).toHaveText(sample.title);
  await expect(title).toBeVisible();
  await expect(note).toHaveText(sample.note);
  await expect(note).toBeVisible();
  const list = scope.locator('ul').filter({ hasText: sample.second });
  const items = list.locator(':scope > li');
  await expect(items).toHaveCount(2);
  const parent = items.nth(0);
  await expect(parent).toContainText(sample.main);
  await expect(parent.locator(':scope > ul > li')).toHaveText([sample.nested]);
  const other = items.nth(1);
  await expect(other).toHaveText(sample.second);
  await expect(other.locator('ul')).toHaveCount(0);
  if (sample.last) await expect(scope.getByText(sample.last, { exact: true })).toBeVisible();
}

async function readFormatted(page, meal, sample) {
  const reader = await openReader(page, meal);
  await assertFormatted(reader, sample);
  await button(reader, 'Close').click();
}

async function replaceLastLine(page, field, value) {
  // The prefilled menu renders its final plain-text line in a separate div.
  await field.focus();
  await field.locator(':scope > div:last-child').selectText();
  await page.keyboard.insertText(value);
}

async function selectDraftLine(field, text) {
  // The first line typed into the editor can be a text node directly in the field.
  await field.evaluate((editable, value) => {
    const walker = document.createTreeWalker(editable, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node && node.textContent !== value) node = walker.nextNode();
    if (!node) throw new Error(`Could not find draft line: ${value}`);

    editable.focus();
    const range = document.createRange();
    range.selectNodeContents(node);
    const selection = document.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }, text);
}

async function createFormattedDraft(page, editor, sample) {
  const field = textbox(editor);
  const toolbar = editor.getByRole('toolbar', { name: 'Format of the menu' });
  await field.fill('');
  await page.keyboard.insertText(sample.title);
  await field.press('Enter');
  await page.keyboard.insertText(sample.note);
  await field.press('Enter');
  await button(toolbar, 'List').click();
  await page.keyboard.insertText(sample.main);
  await field.press('Enter');
  await page.keyboard.insertText(sample.nested);
  await button(toolbar, 'Sub-item (Tab)').click();
  await field.press('Enter');
  await page.keyboard.insertText(sample.second);
  await button(toolbar, 'Up a level (Shift+Tab)').click();
  await selectDraftLine(field, sample.title);
  await button(toolbar, 'Bold (Ctrl+B)').click();
  await selectDraftLine(field, sample.note);
  await button(toolbar, 'Italic (Ctrl+I)').click();
}

const selector = (page) => dialog(page, 'Start from a previous menu');
const menuOptions = (picker) => picker.getByRole('radiogroup', { name: 'Previous menus' }).getByRole('radio');
const historyRequest = (page, meal, { query = '', offset = 0 } = {}) => responseFor(
  page, '/api/staff/menus', 'GET', (params) => params.get('exceptSlotId') === String(meal.slotId)
    && (params.get('search') ?? '') === query && params.get('offset') === String(offset),
);

async function openSelector(page, editor) {
  await button(editor, 'Choose a menu').click();
  const picker = selector(page);
  await expect(menuOptions(picker).first()).toBeVisible();
  return picker;
}

async function searchMenus(page, picker, meal, query) {
  const [response] = await Promise.all([
    historyRequest(page, meal, { query }), picker.getByRole('searchbox', { name: 'Search the menus' }).fill(query),
  ]);
  return (await expectStatus(response, 200)).json();
}

async function pickSource(picker, meal) {
  const option = picker.getByRole('radio', { name: new RegExp(`^${slotWhen(meal)}(?: |$)`) });
  // The radio's associated label is the visible hit target on desktop and phone.
  const label = option.locator('..');
  await label.getByText(slotWhen(meal), { exact: true }).click();
  await expect(option).toBeChecked();
  return label;
}

async function copySource(picker, editor, source) {
  await button(picker, 'Use this menu').click();
  await expect(picker).toBeHidden();
  await expect(editor.getByRole('status')).toContainText(
    `Copied from ${dayName(source.date)}, ${timeRange(source)}.`,
  );
}

async function assertIsolatedHistory() {
  expect(await get('SELECT count(menu)::int AS menus FROM slot'),
    'Run the global history variants in a dedicated database without non-fixture menus').toEqual({ menus: 0 });
}

async function enterLines(page, editor, lines) {
  const field = textbox(editor);
  await field.fill('');
  for (const [i, line] of lines.entries()) {
    if (i > 0) await field.press('Enter');
    if (line) await page.keyboard.insertText(line);
  }
}

test('S1 — employee creates and reopens a slot menu', async ({ scenario: f }) => {
  const target = await createSlot(f);
  const otherMenu = `Other lunch ${f.token}`;
  const other = await createSlot(f, { startsAt: '14:00', endsAt: '15:00', menu: otherMenu });
  const page = await staff(f);
  await chooseStaffDay(page, target.date);
  const editor = await openEditor(page, target);
  const lines = [`Lunch ${f.token}`, 'Barley soup', 'Last course: pears'];
  const menu = lines.join('\n');
  await enterLines(page, editor, lines);
  await saveMenu(page, editor, target, menu);
  await expect(row(page, target).getByText(new RegExp(`^${lines[0]}`))).toBeVisible();
  await readPlain(page, target, menu);
  await reloadDay(page, target.date);
  await readPlain(page, target, menu);
  await readPlain(page, other, otherMenu);
  await assertMenu(page.request, target, menu);
  await assertMenu(page.request, other, otherMenu);
});

test('S2 — staff saves and reopens emphasis and nested lists made with the toolbar', async ({ scenario: f }) => {
  const target = await createSlot(f);
  const sample = formatted(f.token, { footer: false });
  const page = await staff(f);
  await chooseStaffDay(page, target.date);
  const editor = await openEditor(page, target);
  await createFormattedDraft(page, editor, sample);
  await saveMenu(page, editor, target, sample.menu);
  await readFormatted(page, target, sample);
  await reloadDay(page, target.date);
  await readFormatted(page, target, sample);
  await assertMenu(page.request, target, sample.menu);

  const { page: hiker } = await session(f, 'HIKER');
  await chooseBookingDay(hiker, target.date);
  await assertFormatted(await selectBookingMenu(hiker, target), sample);
});

test('S2 — the writing area scrolls to keep the line being written in sight', async ({ scenario: f }) => {
  const target = await createSlot(f);
  const page = await staff(f);
  await chooseStaffDay(page, target.date);
  const editor = await openEditor(page, target);
  const field = textbox(editor);
  await enterLines(page, editor, Array.from({ length: 30 }, (_, i) => `Dish ${i + 1}`));
  await expect(field.getByText('Dish 30', { exact: true })).toBeInViewport({ ratio: 1 });
  // A new empty line at the bottom, then a line typed key by key.
  await field.press('Enter');
  await expect(field.locator('div').last()).toBeInViewport({ ratio: 1 });
  await page.keyboard.type('Apple strudel');
  await expect(field.getByText('Apple strudel', { exact: true })).toBeInViewport({ ratio: 1 });
  // The same in a list.
  await field.press('Enter');
  await button(editor.getByRole('toolbar', { name: 'Format of the menu' }), 'List').click();
  for (let i = 1; i <= 5; i += 1) {
    await page.keyboard.type(`Dessert ${i}`);
    await page.keyboard.press('Enter');
  }
  await page.keyboard.type('Coffee');
  await expect(field.getByText('Coffee', { exact: true })).toBeInViewport({ ratio: 1 });
});

test('S3 — employee changes one dish in a prefilled formatted menu', async ({ scenario: f }) => {
  const original = formatted(f.token);
  const target = await createSlot(f, { menu: original.menu });
  const otherMenu = `Other dish ${f.token}`;
  const other = await createSlot(f, { startsAt: '14:00', endsAt: '15:00', menu: otherMenu });
  const replacement = `Apple cake ${f.token}`;
  const changed = { ...original, last: replacement, menu: original.menu.replace(original.last, replacement) };
  const page = await staff(f);
  await chooseStaffDay(page, target.date);
  const editor = await openEditor(page, target, true);
  await assertFormatted(textbox(editor), original, { editor: true });
  await replaceLastLine(page, textbox(editor), replacement);
  await saveMenu(page, editor, target, changed.menu);
  for (const reload of [false, true]) {
    if (reload) await reloadDay(page, target.date);
    const reader = await openReader(page, target);
    await assertFormatted(reader, changed);
    await expect(reader.getByText(original.last, { exact: true })).toHaveCount(0);
    await button(reader, 'Close').click();
  }
  await readPlain(page, other, otherMenu);
  await assertMenu(page.request, target, changed.menu);
  await assertMenu(page.request, other, otherMenu);
});

for (const { by, phone } of [{ by: 'unique dish', phone: false }, { by: 'ISO service date on a phone', phone: true }]) {
  test(`S4 — previous menus can be searched and copied by ${by}`, async ({ scenario: f }) => {
    await assertIsolatedHistory();
    const target = await createSlot(f);
    const sample = formatted(f.token);
    const source = await createSlot(f, { date: await unusedDay(-60, -2), menu: sample.menu });
    const unrelatedMenu = `Unrelated stew ${f.token}`;
    const unrelated = await createSlot(f, { startsAt: '14:00', endsAt: '15:00', menu: unrelatedMenu });
    const page = await staff(f, { phone });
    await chooseStaffDay(page, target.date);
    const editor = await openEditor(page, target);
    const draft = `Discarded draft ${f.token}`;
    await textbox(editor).fill(draft);
    const picker = await openSelector(page, editor);
    const found = await searchMenus(page, picker, target, phone ? source.date : sample.main);
    expect(found).toEqual({ menus: [menuDto(source, sample.menu)], hasMore: false });
    await expect(menuOptions(picker)).toHaveCount(1);
    const selected = await pickSource(picker, source);
    const preview = phone ? selected : picker.getByRole('region', { name: 'Preview' });
    await assertFormatted(preview, sample);
    await copySource(picker, editor, source);
    await expect(textbox(editor)).not.toContainText(draft);
    await assertFormatted(textbox(editor), sample, { editor: true });
    await saveMenu(page, editor, target, sample.menu);
    await reloadDay(page, target.date);
    await readFormatted(page, target, sample);
    await readPlain(page, unrelated, unrelatedMenu);
    await assertMenu(page.request, target, sample.menu);
    await assertMenu(page.request, source, sample.menu);
    await assertMenu(page.request, unrelated, unrelatedMenu);
  });
}

test('S4 — an unmatched search cannot be applied', async ({ scenario: f }) => {
  await assertIsolatedHistory();
  const target = await createSlot(f);
  await createSlot(f, { startsAt: '14:00', endsAt: '15:00', menu: `Risotto ${f.token}` });
  const page = await staff(f);
  await chooseStaffDay(page, target.date);
  const editor = await openEditor(page, target);
  const picker = await openSelector(page, editor);
  const query = `No matching dish ${f.token}`;
  expect(await searchMenus(page, picker, target, query)).toEqual({ menus: [], hasMore: false });
  await expect(picker.getByText(`No menu has "${query}". Try a dish or a day.`, { exact: true })).toBeVisible();
  await expect(menuOptions(picker)).toHaveCount(0);
  await expect(button(picker, 'Use this menu')).toBeDisabled();
});

test('S4 — older results append to the existing page and retain their full preview', async ({ scenario: f }) => {
  await assertIsolatedHistory();
  const target = await createSlot(f);
  const history = [];
  const sample = formatted(f.token);
  const date = await unusedDay(-60, -2);
  for (let i = 0; i < 11; i += 1) {
    const menu = i === 0 ? sample.menu : `Historical dish ${i} ${f.token}`;
    const startsAt = `${String(i + 8).padStart(2, '0')}:00`;
    const endsAt = `${String(i + 9).padStart(2, '0')}:00`;
    history.push({ ...await createSlot(f, { date, startsAt, endsAt, menu }), menu });
  }
  const [oldest] = history;
  const page = await staff(f);
  await chooseStaffDay(page, target.date);
  const [initial, editor] = await Promise.all([historyRequest(page, target), openEditor(page, target)]);
  expect(await (await expectStatus(initial, 200)).json()).toEqual({
    menus: history.slice(1).reverse().map((meal) => menuDto(meal, meal.menu)), hasMore: true,
  });
  const picker = await openSelector(page, editor);
  const options = menuOptions(picker);
  await expect(options).toHaveCount(10);
  for (const [index, meal] of history.slice(1).reverse().entries()) {
    await expect(options.nth(index)).toHaveAccessibleName(`${slotWhen(meal)} ${meal.menu}`);
  }
  const more = button(picker, 'Show older menus');
  const [older] = await Promise.all([historyRequest(page, target, { offset: 10 }), more.click()]);
  expect(await (await expectStatus(older, 200)).json())
    .toEqual({ menus: [menuDto(oldest, sample.menu)], hasMore: false });
  await expect(options).toHaveCount(11);
  for (const [index, meal] of history.slice(1).reverse().entries()) {
    await expect(options.nth(index)).toHaveAccessibleName(`${slotWhen(meal)} ${meal.menu}`);
  }
  await pickSource(picker, oldest);
  await assertFormatted(picker.getByRole('region', { name: 'Preview' }), sample);
  await expect(more).toHaveCount(0);
});

test('S4 — empty menu history omits reuse and still allows writing', async ({ scenario: f }) => {
  await assertIsolatedHistory();
  const target = await createSlot(f);
  const page = await staff(f);
  await chooseStaffDay(page, target.date);
  const [response, editor] = await Promise.all([historyRequest(page, target), openEditor(page, target)]);
  expect(await (await expectStatus(response, 200)).json()).toEqual({ menus: [], hasMore: false });
  await expect(button(editor, 'Choose a menu')).toHaveCount(0);
  await expect(button(editor, 'Start from a previous menu')).toHaveCount(0);
  const menu = `First menu ${f.token}`;
  await textbox(editor).fill(menu);
  await saveMenu(page, editor, target, menu);
  await reloadDay(page, target.date);
  await readPlain(page, target, menu);
  await assertMenu(page.request, target, menu);
});

for (const reuse of [true, false]) {
  test(`S5 — editing ${reuse ? 'a reused historical menu' : 'one of two identical menus'} changes only the target`, async ({ scenario: f }) => {
    const original = formatted(f.token);
    const target = await createSlot(f, { menu: reuse ? null : original.menu });
    const date = reuse ? await unusedDay(-60, -2) : f.date;
    const source = await createSlot(f, { date, startsAt: '14:00', endsAt: '15:00', menu: original.menu });
    const page = await staff(f);
    await chooseStaffDay(page, target.date);
    const editor = await openEditor(page, target, !reuse);
    if (reuse) {
      const picker = await openSelector(page, editor);
      expect((await searchMenus(page, picker, target, original.main)).menus).toEqual([menuDto(source, original.menu)]);
      await pickSource(picker, source);
      await copySource(picker, editor, source);
    }
    await assertFormatted(textbox(editor), original, { editor: true });
    const replacement = `Fruit salad ${f.token}`;
    const changed = { ...original, last: replacement, menu: original.menu.replace(original.last, replacement) };
    await replaceLastLine(page, textbox(editor), replacement);
    await saveMenu(page, editor, target, changed.menu);
    await reloadDay(page, target.date);
    const reader = await openReader(page, target);
    await assertFormatted(reader, changed);
    await expect(reader.getByText(original.last, { exact: true })).toHaveCount(0);
    await button(reader, 'Close').click();
    if (reuse) {
      // The staff strip begins at the browser's current civil date. Revisit the past slot
      // with a clock on that day, after its end, while the real backend serves its saved menu.
      await page.clock.setFixedTime(clock.at(source.date, '16:00', ZONE));
      await reloadDay(page, source.date);
      const historical = await openReader(page, source);
      await assertFormatted(historical, original);
      await expect(button(historical, 'Edit menu')).toHaveCount(0);
      await expect(button(historical, 'Delete menu')).toHaveCount(0);
    } else {
      await readFormatted(page, source, original);
    }
    await assertMenu(page.request, source, original.menu);
    await assertMenu(page.request, target, changed.menu);
  });
}

async function bookFixture(user, meal) {
  return bookings.createWithTableAssignments({
    hikerId: user.id, slotId: meal.slotId, partySize: 2, requirements: [],
    tableAssignments: [{ tableId: meal.firstTableId, seatCount: 2 }],
  });
}

async function slotIdentity(meal) {
  const slot = await get(`
    SELECT id AS "slotId", service_date::text AS date, to_char(starts_at, 'HH24:MI') AS "startsAt",
      to_char(ends_at, 'HH24:MI') AS "endsAt", table_set_id AS "tableSetId"
    FROM slot WHERE id = $1
  `, [meal.slotId]);
  const tables = await all('SELECT * FROM hut_table WHERE table_set_id = $1 ORDER BY id', [meal.tableSetId]);
  return { slot, tables };
}

async function bookingSnapshot(id) {
  return {
    booking: await get('SELECT * FROM booking WHERE id = $1', [id]),
    tables: await all('SELECT * FROM booking_table WHERE booking_id = $1 ORDER BY hut_table_id', [id]),
  };
}

async function availability(api, meal, partySize = 3) {
  const response = await expectStatus(
    await api.get(`/api/slots/${meal.slotId}/seating`, { params: { partySize } }), 200,
  );
  const tables = await slots.findAvailableTablesBySlotId(meal.slotId);
  return { seating: await response.json(), tables };
}

async function findFromOtherSlot(page, pickerSlot, query) {
  const editor = await openEditor(page, pickerSlot);
  const picker = await openSelector(page, editor);
  const found = await searchMenus(page, picker, pickerSlot, query);
  return { editor, picker, found };
}

async function closeSearch(picker, editor) {
  await button(picker, 'Back').click();
  await button(editor, 'Cancel').click();
  await expect(editor).toBeHidden();
}

for (const duplicate of [false, true]) {
  test(`S6 — deleting a menu preserves seating ${duplicate ? 'and a surviving identical menu' : 'and removes the only history match'}`, async ({ scenario: f }) => {
    const sample = formatted(f.token);
    const otherMenu = `Unrelated stew ${f.token}`;
    const other = await createSlot(f, { startsAt: '14:00', endsAt: '15:00', menu: otherMenu });
    const surviving = duplicate
      ? await createSlot(f, { startsAt: '16:00', endsAt: '17:00', menu: sample.menu })
      : null;
    const target = await createSlot(f, { menu: sample.menu });
    const pickerSlot = await createSlot(f, { startsAt: '18:00', endsAt: '19:00' });
    const hiker = await createAccount(f, 'HIKER');
    const booking = await bookFixture(hiker, target);
    const page = await staff(f);
    await chooseStaffDay(page, target.date);
    const identity = await slotIdentity(target);
    const reservation = await bookingSnapshot(booking.id);
    const free = await availability(page.request, target);
    expect(reservation.booking.cancelled_at).toBeNull();
    expect(reservation.tables).toHaveLength(1);
    expect(free.seating).toEqual({ slotId: target.slotId, partySize: 3, tables: [{ tableNumber: 1, seats: 3 }] });
    const before = await findFromOtherSlot(page, pickerSlot, sample.main);
    expect(before.found).toEqual({ menus: [menuDto(target, sample.menu)], hasMore: false });
    await expect(menuOptions(before.picker)).toHaveCount(1);
    await pickSource(before.picker, target);
    await closeSearch(before.picker, before.editor);

    await deleteMenu(page, target);
    await assertEmpty(page, target);
    await reloadDay(page, target.date);
    await assertEmpty(page, target);
    await assertMenu(page.request, target, null);
    expect(await slotIdentity(target)).toEqual(identity);
    expect(await bookingSnapshot(booking.id)).toEqual(reservation);
    expect(await availability(page.request, target)).toEqual(free);
    await readPlain(page, other, otherMenu);
    await assertMenu(page.request, other, otherMenu);
    if (surviving) await readFormatted(page, surviving, sample);

    const after = await findFromOtherSlot(page, pickerSlot, sample.main);
    expect(after.found).toEqual({
      menus: surviving ? [menuDto(surviving, sample.menu)] : [], hasMore: false,
    });
    await expect(menuOptions(after.picker)).toHaveCount(surviving ? 1 : 0);
    if (surviving) {
      await pickSource(after.picker, surviving);
      await assertFormatted(after.picker.getByRole('region', { name: 'Preview' }), sample);
      await assertMenu(page.request, surviving, sample.menu);
    } else {
      await expect(after.picker.getByText(`No menu has "${sample.main}". Try a dish or a day.`)).toBeVisible();
      await expect(button(after.picker, 'Use this menu')).toBeDisabled();
    }
    await closeSearch(after.picker, after.editor);

    const editor = await openEditor(page, target);
    const newMenu = `New stew ${f.token}`;
    await textbox(editor).fill(newMenu);
    await saveMenu(page, editor, target, newMenu);
    await reloadDay(page, target.date);
    await readPlain(page, target, newMenu);
    await assertMenu(page.request, target, newMenu);
  });
}

function observeMenuWrites(page, meal) {
  const writes = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === menuPath(meal) && ['PUT', 'DELETE'].includes(request.method())) {
      writes.push(request.method());
    }
  });
  return writes;
}

const invalidDrafts = [
  { title: 'empty creation', lines: [], error: EMPTY_ERROR },
  { title: 'whitespace-only creation', lines: ['   ', '  '], error: EMPTY_ERROR },
  { title: 'an empty bullet', lines: [], format: 'List', error: EMPTY_ERROR },
  { title: 'formatting with no visible text', lines: [], format: 'Bold (Ctrl+B)', error: EMPTY_ERROR },
  { title: 'an empty edit', editing: true, lines: [], error: EMPTY_ERROR },
];

for (const { title, lines, format, error, length = 0, editing = false } of invalidDrafts) {
  test(`S7 — ${title} is rejected without changing the saved menu`, async ({ scenario: f }) => {
    const original = editing ? `Original dinner ${f.token}\nFinish with apple cake` : null;
    const target = await createSlot(f, { menu: original });
    const page = await staff(f);
    const writes = observeMenuWrites(page, target);
    await chooseStaffDay(page, target.date);
    const editor = await openEditor(page, target, editing);
    await enterLines(page, editor, lines);
    if (format) {
      await button(editor.getByRole('toolbar', { name: 'Format of the menu' }), format).click();
      if (format === 'List') {
        const bullet = textbox(editor).locator('ul > li');
        await expect(bullet).toBeVisible();
        await expect(bullet).toHaveText('');
      } else {
        await expect(button(editor, format)).toHaveAttribute('aria-pressed', 'true');
      }
    }
    await expect(textbox(editor)).toHaveAccessibleDescription(new RegExp(`${length} / 2000$`));
    await button(editor, 'Save menu').click();
    await expect(editor.getByText(error, { exact: true })).toBeVisible();
    await expect(textbox(editor)).toHaveAttribute('aria-invalid', 'true');
    await assertMenu(page.request, target, original);
    await reloadDay(page, target.date);
    if (editing) await readPlain(page, target, original);
    else await assertEmpty(page, target);
    await assertMenu(page.request, target, original);
    expect(writes).toEqual([]);
  });
}

test('S7 — a normalized menu of exactly 2000 Unicode code points is saved in full', async ({ scenario: f }) => {
  const target = await createSlot(f);
  const page = await staff(f);
  await chooseStaffDay(page, target.date);
  const editor = await openEditor(page, target);
  await enterLines(page, editor, ['', `${BOUNDARY}  `, '']);
  await expect(textbox(editor)).toHaveAccessibleDescription(/2000 \/ 2000$/);
  await saveMenu(page, editor, target, BOUNDARY);
  await readPlain(page, target, BOUNDARY);
  await reloadDay(page, target.date);
  await readPlain(page, target, BOUNDARY);
  await assertMenu(page.request, target, BOUNDARY);
});

for (const editing of [false, true]) {
  test(`S7 — the editor takes no more than 2000 code points (${editing ? 'edit' : 'creation'})`, async ({ scenario: f }) => {
    const original = editing ? `Original dinner ${f.token}` : null;
    const target = await createSlot(f, { menu: original });
    const page = await staff(f);
    await chooseStaffDay(page, target.date);
    const editor = await openEditor(page, target, editing);
    await enterLines(page, editor, [`${BOUNDARY}X`]);
    await expect(textbox(editor)).toHaveAccessibleDescription(/2000 \/ 2000$/);
    await expect(textbox(editor)).toHaveText(BOUNDARY);
    await page.keyboard.type('Y');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Y');
    await expect(textbox(editor)).toHaveText(BOUNDARY);
    // Bold would add its marks past the limit: it is not applied.
    await textbox(editor).press('ControlOrMeta+a');
    await button(editor, 'Bold (Ctrl+B)').click();
    await expect(textbox(editor).locator('b, strong')).toHaveCount(0);
    await expect(textbox(editor)).toHaveAccessibleDescription(/2000 \/ 2000$/);
    // A pasted text is cut to what fits.
    await textbox(editor).press('ArrowRight');
    for (let i = 0; i < 3; i += 1) await textbox(editor).press('Backspace');
    await textbox(editor).evaluate((field) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', '12345');
      field.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    });
    const menu = `${'a'.repeat(1997)}123`;
    await expect(textbox(editor)).toHaveText(menu);
    await expect(textbox(editor)).toHaveAccessibleDescription(/2000 \/ 2000$/);
    await expect(editor.getByText(LENGTH_ERROR, { exact: true })).toHaveCount(0);
    await saveMenu(page, editor, target, menu);
    await assertMenu(page.request, target, menu);
  });
}

for (const variant of ['creation', 'edit', 'back from the selector', 'copied draft', 'delete confirmation']) {
  test(`S8 — leaving the flow (${variant}) preserves the original saved state`, async ({ scenario: f }) => {
    const editing = ['edit', 'delete confirmation'].includes(variant);
    const original = editing ? `Original soup ${f.token}` : null;
    const target = await createSlot(f, { menu: original });
    const selecting = ['back from the selector', 'copied draft'].includes(variant);
    const sample = formatted(f.token);
    const source = selecting ? await createSlot(f, { startsAt: '14:00', endsAt: '15:00', menu: sample.menu }) : null;
    const page = await staff(f);
    const writes = observeMenuWrites(page, target);
    await chooseStaffDay(page, target.date);
    if (variant === 'delete confirmation') {
      const confirmation = await openDelete(page, target);
      await button(confirmation, 'Keep the menu').click();
      await expect(confirmation.getByRole('alert')).toHaveCount(0);
      await expect(confirmation.getByText(original, { exact: true })).toBeVisible();
      await button(confirmation, 'Close').click();
    } else {
      const editor = await openEditor(page, target, editing);
      const field = textbox(editor);
      const draft = `Unsaved draft ${f.token}`;
      await field.fill(draft);
      if (variant === 'back from the selector') {
        await field.press('ControlOrMeta+a');
        await button(editor.getByRole('toolbar', { name: 'Format of the menu' }), 'Bold (Ctrl+B)').click();
        const picker = await openSelector(page, editor);
        await button(picker, 'Back').click();
        await expect(picker).toBeHidden();
        await expect(field).toHaveText(draft);
        await expect(field.locator('b, strong')).toHaveText(draft);
      } else if (variant === 'copied draft') {
        const picker = await openSelector(page, editor);
        expect((await searchMenus(page, picker, target, sample.main)).menus).toEqual([menuDto(source, sample.menu)]);
        await pickSource(picker, source);
        await copySource(picker, editor, source);
        await assertFormatted(field, sample, { editor: true });
      }
      await button(editor, 'Cancel').click();
      await expect(editor).toBeHidden();
    }
    await reloadDay(page, target.date);
    if (editing) await readPlain(page, target, original);
    else await assertEmpty(page, target);
    await assertMenu(page.request, target, original);
    if (source) {
      await readFormatted(page, source, sample);
      await assertMenu(page.request, source, sample.menu);
    }
    expect(writes).toEqual([]);
  });
}

async function assertMenuControls(page, meal, menu, locked) {
  if (menu === null) {
    await assertEmpty(page, meal, locked);
    return;
  }
  const reader = await openReader(page, meal);
  await expect(reader.getByText(menu, { exact: true })).toBeVisible();
  if (locked) {
    await expect(reader.getByRole('status')).toHaveText('This slot has started: its menu stays as it is.');
    await expect(button(reader, 'Edit menu')).toHaveCount(0);
    await expect(button(reader, 'Delete menu')).toHaveCount(0);
  } else {
    await expect(button(reader, 'Edit menu')).toBeEnabled();
    await expect(button(reader, 'Delete menu')).toBeEnabled();
  }
  await button(reader, 'Close').click();
}

for (const state of ['with a saved menu', 'without a menu']) {
  test(`S9 — future, ongoing and completed slots ${state} expose the right controls`, async ({ scenario: f }) => {
    const savedMenus = state === 'with a saved menu';
    const meals = [];
    for (const { startsAt, endsAt, locked } of [
      { startsAt: '12:00', endsAt: '13:00', locked: true },
      { startsAt: '14:00', endsAt: '15:00', locked: true },
      { startsAt: '18:00', endsAt: '19:00', locked: false },
    ]) {
      const menu = savedMenus ? `Dish served at ${startsAt} ${f.token}` : null;
      meals.push({ ...await createSlot(f, { startsAt, endsAt, menu }), menu, locked });
    }
    const page = await staff(f, { now: clock.at(f.date, '14:30', ZONE) });
    await chooseStaffDay(page, f.date);
    for (const meal of meals) await assertMenuControls(page, meal, meal.menu, meal.locked);
    await reloadDay(page, f.date);
    for (const meal of meals) {
      await assertMenuControls(page, meal, meal.menu, meal.locked);
      await assertMenu(page.request, meal, meal.menu);
    }
  });

  test(`S9 — a slot ${state} locks at the exact browser start instant`, async ({ scenario: f }) => {
    const menu = state === 'with a saved menu' ? `Exact start soup ${f.token}` : null;
    const target = await createSlot(f, { menu });
    const start = clock.at(target.date, target.startsAt, ZONE);
    const page = await staff(f, { now: new Date(start.getTime() - 1) });
    await chooseStaffDay(page, target.date);
    await assertMenuControls(page, target, menu, false);
    await page.clock.setFixedTime(start);
    await reloadDay(page, target.date);
    await assertMenuControls(page, target, menu, true);
    await assertMenu(page.request, target, menu);
  });
}

for (const action of ['create', 'edit', 'delete']) {
  test(`S10 — real backend rejects a stale ${action} opened with the browser clock before a historical slot`, async ({ scenario: f }) => {
    const initial = action === 'create' ? null : `Historical menu ${f.token}`;
    const target = await createSlot(f, { date: await unusedDay(-60, -2), menu: initial });
    const start = clock.at(target.date, target.startsAt, ZONE);
    const page = await staff(f, { now: new Date(start.getTime() - 1) });
    await chooseStaffDay(page, target.date);
    const actionDialog = action === 'delete' ? await openDelete(page, target)
      : await openEditor(page, target, action === 'edit');
    const draft = `Rejected menu ${f.token}`;
    if (action !== 'delete') await textbox(actionDialog).fill(draft);
    const [response] = await Promise.all([
      responseFor(page, menuPath(target), action === 'delete' ? 'DELETE' : 'PUT'),
      button(actionDialog, action === 'delete' ? 'Delete menu' : 'Save menu').click(),
    ]);
    await expectStatus(response, 422);
    expect(await response.json()).toMatchObject({ code: 'MENU_LOCKED' });
    if (action !== 'delete') expect(response.request().postDataJSON()).toEqual({ menu: draft });
    await expect(actionDialog).toBeHidden();
    await expect(page.getByRole('alert')).toHaveText('This slot has started: its menu can no longer be changed.');
    await page.clock.setFixedTime(clock.at(target.date, target.endsAt, ZONE));
    await reloadDay(page, target.date);
    await assertMenuControls(page, target, initial, true);
    await assertMenu(page.request, target, initial);
  });
}

for (const save of [true, false]) {
  test(`S11 — staff can ${save ? 'save the prompted menu' : 'skip the menu prompt'} after adding a slot`, async ({ scenario: f }) => {
    const set = await createTableSet(f);
    const page = await staff(f, { phone: !save });
    const date = f.date;
    const startsAt = '18:00';
    const endsAt = '19:00';
    await chooseStaffDay(page, date);
    await expect(page.getByText(`No slots on ${dayName(date)}.`, { exact: true })).toBeVisible();
    const dayHeader = page.getByRole('heading', { level: 2, name: dayName(date), exact: true }).locator('..');
    await button(save ? dayHeader : page.getByRole('main'), '+ Add a slot').click();
    const add = dialog(page, 'Add a slot');
    await expect(add.getByRole('textbox', { name: 'Day', exact: true })).toHaveValue(date);
    await add.getByLabel('Starts at').fill(startsAt);
    await add.getByLabel('Ends at').fill(endsAt);
    const choice = add.getByRole('radio', { name: new RegExp(set.tableSetName) });
    await choice.locator('..').getByText(set.tableSetName, { exact: true }).click();
    await expect(choice).toBeChecked();
    const [response] = await Promise.all([
      responseFor(page, '/api/staff/slots', 'POST'), button(add, 'Add slot').click(),
    ]);
    await expectStatus(response, 201);
    const created = await response.json();
    f.slotIds.push(created.slotId);
    const target = { slotId: created.slotId, date, startsAt, endsAt, ...set };
    expect(created).toMatchObject({ date, startsAt, endsAt, tableSet: { tableSetId: set.tableSetId, name: set.tableSetName } });
    const editor = dialog(page, 'Write the menu');
    await expect(add).toBeHidden();
    await expect(editor.getByText(slotLabel(target), { exact: true })).toBeVisible();
    await expect(editor.getByRole('status')).toContainText('Slot added. Write its menu now, or skip');
    const menu = save ? `First supper ${f.token}` : null;
    if (save) {
      await textbox(editor).fill(menu);
      await saveMenu(page, editor, target, menu);
    } else {
      await button(editor, 'Skip for now').click();
      await expect(editor).toBeHidden();
    }
    await reloadDay(page, date);
    expect(await all('SELECT id FROM slot WHERE service_date = $1', [date])).toEqual([{ id: target.slotId }]);
    expect((await slotIdentity(target)).slot).toEqual({ slotId: target.slotId, date, startsAt, endsAt, tableSetId: set.tableSetId });
    if (save) await readPlain(page, target, menu);
    else await assertEmpty(page, target);
    await assertMenu(page.request, target, menu);
  });
}

for (const role of ['EMPLOYEE', 'WARDEN']) {
  test(`S12 — ${role.toLowerCase()} can edit, delete and create slot menus`, async ({ scenario: f }) => {
    const original = `Original chowder ${f.token}`;
    const target = await createSlot(f, { menu: original });
    const { page, api } = await session(f, role);
    await chooseStaffDay(page, target.date);
    const edit = await openEditor(page, target, true);
    await expect(textbox(edit)).toHaveText(original);
    const changed = `Edited chowder ${f.token}`;
    await textbox(edit).fill(changed);
    await saveMenu(page, edit, target, changed);
    await readPlain(page, target, changed);
    await assertMenu(api, target, changed);
    await deleteMenu(page, target);
    await assertEmpty(page, target);
    await assertMenu(api, target, null);
    const write = await openEditor(page, target);
    const replacement = `Replacement bisque ${f.token}`;
    await textbox(write).fill(replacement);
    await saveMenu(page, write, target, replacement);
    await reloadDay(page, target.date);
    await readPlain(page, target, replacement);
    await assertMenu(api, target, replacement);
  });
}

for (const { role, status } of [{ role: 'HIKER', status: 403 }, { role: null, status: 401 }]) {
  test(`S12 — a ${role ? 'hiker' : 'visitor'} cannot manage slot menus`, async ({ scenario: f }) => {
    const original = `Reserved soup ${f.token}`;
    const target = await createSlot(f, { menu: original });
    const staffPage = await staff(f);
    const { page, api } = await session(f, role);
    if (!role) await page.goto('/');
    await expect(page.getByRole('link', { name: 'Slots & tables', exact: true })).toHaveCount(0);
    await page.goto('/slots');
    if (role) await expect(page.getByRole('heading', { name: 'Staff only' })).toBeVisible();
    else await expect(page).toHaveURL(/\/login$/);
    for (const name of ['Write the menu', 'Edit menu', 'Delete menu', 'Show menu']) {
      await expect(button(page, name)).toHaveCount(0);
    }
    const checkUnchanged = async () => {
      await reloadDay(staffPage, target.date);
      await readPlain(staffPage, target, original);
      await assertMenu(api, target, original);
    };
    await expectStatus(await api.get('/api/staff/menus'), status);
    await checkUnchanged();
    await expectStatus(await api.put(menuPath(target), { data: { menu: `Denied write ${f.token}` } }), status);
    await checkUnchanged();
    await expectStatus(await api.delete(menuPath(target)), status);
    await checkUnchanged();
  });
}


const chosenMenu = (page) => page.getByRole('region', { name: 'Menu of the chosen time', exact: true });
const bookingSummary = (page) => page.getByRole('complementary', { name: 'Your booking', exact: true });
const bookingReference = (id) => `QUOTA-${String(id).padStart(5, '0')}`;
const bookingCard = (page, id) => page.getByRole('listitem', { name: `Booking ${bookingReference(id)}`, exact: true });
const bookingMenu = (page, id) => bookingCard(page, id)
  .getByRole('region', { name: `Menu of booking ${bookingReference(id)}`, exact: true });
const noMenuForBooking = 'No menu yet for this time.';
const noMenuForBookableSlot = `${noMenuForBooking} You can still book it.`;

async function chooseBookingDay(page, date) {
  const day = page.getByRole('radio', { name: dayName(date), exact: true });
  await day.click();
  await expect(day).toHaveAttribute('aria-checked', 'true');
}

async function selectBookingMenu(page, meal) {
  const time = page.getByRole('radio', { name: new RegExp(`^${timeRange(meal)} `) });
  await time.click();
  await expect(time).toHaveAttribute('aria-checked', 'true');
  return chosenMenu(page);
}

async function setSearchTime(page, label, hour) {
  await button(page, label).click();
  const picker = dialog(page, `Choose ${label.toLowerCase()} time`);
  await picker.getByLabel(`${label} hour`).selectOption(hour);
  await picker.getByLabel(`${label} minute`).selectOption('00');
  await button(picker, 'Done').click();
  await expect(picker).toBeHidden();
}

async function searchReaderAvailability(page, date, partySize = 3) {
  await page.goto('/');
  await page.getByLabel('Day', { exact: true }).fill(date);
  await page.getByLabel('People', { exact: true }).fill(String(partySize));
  await setSearchTime(page, 'From', '11');
  await setSearchTime(page, 'To', '16');
  await button(page, 'Check availability').click();
  await expect(page).toHaveURL(/\/book\?/);
  expect((await page.context().cookies()).some(({ name }) => name === 'sid')).toBe(false);
}

async function navigateToBookings(page, reload = false) {
  const [response] = await Promise.all([
    responseFor(page, '/api/bookings'),
    reload ? page.reload() : page.goto('/bookings'),
  ]);
  await expectStatus(response, 200);
  await expect(page.getByRole('heading', { name: 'My bookings', exact: true })).toBeVisible();
  return response.json();
}

async function assertBookingCard(page, id, meal, partySize, tableNumber = 1) {
  const card = bookingCard(page, id);
  await expect(card.getByText(bookingReference(id), { exact: true })).toBeVisible();
  await expect(card.getByRole('heading', { name: `${dayName(meal.date)}, ${timeRange(meal)}`, exact: true })).toBeVisible();
  await expect(card.getByText(`${partySize} people`, { exact: true })).toBeVisible();
  await expect(card.getByRole('list', { name: 'Tables' })).toContainText(`T${tableNumber}`);
}

async function openInlineMenu(scope) {
  const show = button(scope, 'Show menu');
  await expect(show).toHaveAttribute('aria-expanded', 'false');
  await show.click();
  await expect(button(scope, 'Hide menu')).toHaveAttribute('aria-expanded', 'true');
  return scope.getByRole('group', { name: 'Menu', exact: true });
}

async function assertPlainReader(scope, menu, other) {
  await expect(scope.getByRole('paragraph')).toHaveText(menu.split('\n'));
  for (const line of menu.split('\n')) await expect(scope.getByText(line, { exact: true })).toBeVisible();
  if (other) await expect(scope).not.toContainText(other);
}

async function assertReaderState(scope, menu, { inline = false, previous, empty = noMenuForBookableSlot } = {}) {
  if (menu === null) {
    await expect(scope.getByRole('paragraph')).toHaveText(empty);
    await expect(scope.getByText(empty, { exact: true })).toBeVisible();
    await expect(button(scope, 'Show menu')).toHaveCount(0);
  } else {
    await assertPlainReader(inline ? await openInlineMenu(scope) : scope, menu);
    await expect(scope).not.toContainText(noMenuForBooking);
  }
  if (previous) {
    for (const line of previous.split('\n')) await expect(scope).not.toContainText(line);
  }
}

test('S13 — selected booking menu follows A, B and A again', async ({ scenario: f }) => {
  const first = formatted(`${f.token}-A`);
  const second = formatted(`${f.token}-B`);
  const a = await createSlot(f, { menu: first.menu });
  const b = await createSlot(f, { startsAt: '14:00', endsAt: '15:00', menu: second.menu });
  const { page } = await session(f, 'HIKER');
  await chooseBookingDay(page, f.date);
  await button(page, 'One more').click();

  for (const [meal, expected, other] of [[a, first, second], [b, second, first], [a, first, second]]) {
    const menu = await selectBookingMenu(page, meal);
    await assertFormatted(menu, expected);
    await expect(menu).not.toContainText(other.title);
  }
});

test('S14 — each upcoming booking keeps its own expandable menu after reload', async ({ scenario: f }) => {
  const first = formatted(`${f.token}-A`);
  const second = formatted(`${f.token}-B`);
  const a = await createSlot(f, { menu: first.menu });
  const b = await createSlot(f, { startsAt: '14:00', endsAt: '15:00', menu: second.menu });
  const { page, user } = await session(f, 'HIKER');
  const bookingA = await bookFixture(user, a);
  const bookingB = await bookFixture(user, b);
  const before = await Promise.all([bookingA, bookingB].map(({ id }) => bookingSnapshot(id)));

  await navigateToBookings(page);
  const menuA = bookingMenu(page, bookingA.id);
  const menuB = bookingMenu(page, bookingB.id);
  await assertFormatted(await openInlineMenu(menuA), first);
  await expect(menuA).not.toContainText(second.title);
  await expect(button(menuB, 'Show menu')).toHaveAttribute('aria-expanded', 'false');
  await button(menuA, 'Hide menu').click();
  await expect(menuA.getByRole('group', { name: 'Menu', exact: true })).toHaveCount(0);
  await expect(button(menuA, 'Show menu')).toHaveAttribute('aria-expanded', 'false');
  await assertBookingCard(page, bookingA.id, a, 2);
  await assertFormatted(await openInlineMenu(menuB), second);
  await expect(menuB).not.toContainText(first.title);

  await navigateToBookings(page, true);
  await assertBookingCard(page, bookingA.id, a, 2);
  await assertBookingCard(page, bookingB.id, b, 2);
  await assertFormatted(await openInlineMenu(menuA), first);
  await assertFormatted(await openInlineMenu(menuB), second);
  expect(await Promise.all([bookingA, bookingB].map(({ id }) => bookingSnapshot(id)))).toEqual(before);
});

for (const phone of [false, true]) {
  test(`S15 — public reader follows the selected slot on ${phone ? 'mobile' : 'desktop'}`, async ({ scenario: f }) => {
    const first = formatted(`${f.token}-A`);
    const second = formatted(`${f.token}-B`);
    const a = await createSlot(f, { menu: first.menu });
    const b = await createSlot(f, { startsAt: '14:00', endsAt: '15:00', menu: second.menu });
    const { page } = await session(f, null, { phone });
    if (phone) await page.setViewportSize({ width: 390, height: 844 });
    else await page.setViewportSize({ width: 1280, height: 800 });

    await searchReaderAvailability(page, f.date);
    for (const [meal, expected, other] of [[a, first, second], [b, second, first]]) {
      const menu = await selectBookingMenu(page, meal);
      await assertFormatted(phone ? await openInlineMenu(menu) : menu, expected);
      await expect(menu).not.toContainText(other.title);
      await expect(page.getByRole('button', { name: /^(Edit menu|Delete menu|Write the menu)$/ })).toHaveCount(0);
    }
    expect((await page.context().cookies()).some(({ name }) => name === 'sid')).toBe(false);
  });
}

for (const operation of ['create', 'edit', 'delete']) {
  const scenario = operation === 'delete' ? 'S17' : 'S16';
  test(`${scenario} — staff ${operation} propagates to all three reader surfaces`, async ({ scenario: f }) => {
    const original = [`Original soup ${f.token}`, `Original tart ${f.token}`].join('\n');
    const changed = [`Updated polenta ${f.token}`, `Updated pear ${f.token}`].join('\n');
    const comparison = [`Comparison risotto ${f.token}`, `Comparison cake ${f.token}`].join('\n');
    const initial = operation === 'create' ? null : original;
    const final = operation === 'delete' ? null : changed;
    const target = await createSlot(f, { menu: initial });
    const other = await createSlot(f, { startsAt: '14:00', endsAt: '15:00', menu: comparison });
    const manager = await staff(f);
    const hiker = await session(f, 'HIKER');
    const visitor = await session(f, null);
    const reservation = await bookFixture(hiker.user, target);
    const otherBooking = await bookFixture(hiker.user, other);
    const before = await Promise.all([reservation, otherBooking].map(({ id }) => bookingSnapshot(id)));
    expect(before[0].booking.cancelled_at).toBeNull();
    const availableBefore = await availability(visitor.api, target);

    async function readSurfaces(expected, previous) {
      await hiker.page.goto('/book');
      await chooseBookingDay(hiker.page, target.date);
      await button(hiker.page, 'One more').click();
      await button(hiker.page, 'One more').click();
      await assertReaderState(await selectBookingMenu(hiker.page, target), expected, { previous });
      await expect(button(bookingSummary(hiker.page), 'Review booking')).toBeEnabled();
      await assertPlainReader(await selectBookingMenu(hiker.page, other), comparison, expected?.split('\n')[0]);

      await navigateToBookings(hiker.page);
      await assertBookingCard(hiker.page, reservation.id, target, 2);
      await assertBookingCard(hiker.page, otherBooking.id, other, 2);
      await assertReaderState(bookingMenu(hiker.page, reservation.id), expected, {
        inline: true, previous, empty: noMenuForBooking,
      });
      await assertPlainReader(await openInlineMenu(bookingMenu(hiker.page, otherBooking.id)), comparison,
        expected?.split('\n')[0]);

      await searchReaderAvailability(visitor.page, target.date);
      await assertReaderState(await selectBookingMenu(visitor.page, target), expected, { previous });
      const answer = visitor.page.getByRole('status', { name: 'Table availability' });
      await expect(answer.getByText('Available', { exact: true })).toBeVisible();
      await expect(answer.getByText('3 at table 1', { exact: true })).toBeVisible();
      await assertPlainReader(await selectBookingMenu(visitor.page, other), comparison, expected?.split('\n')[0]);
    }

    await readSurfaces(initial);
    await chooseStaffDay(manager, target.date);
    if (operation === 'delete') await deleteMenu(manager, target);
    else {
      const editor = await openEditor(manager, target, operation === 'edit');
      await enterLines(manager, editor, changed.split('\n'));
      await saveMenu(manager, editor, target, changed);
    }
    await assertMenu(visitor.api, target, final);
    await assertMenu(visitor.api, other, comparison);
    await readSurfaces(final, initial);
    expect(await Promise.all([reservation, otherBooking].map(({ id }) => bookingSnapshot(id)))).toEqual(before);
    expect(await availability(visitor.api, target)).toEqual(availableBefore);
  });
}

test('S18 — a hiker reviews, confirms and finds a booking without a menu', async ({ scenario: f, confirmationMail }) => {
  const target = await createSlot(f);
  const { page, user } = await session(f, 'HIKER');
  // The smaller fixture table seats this party with fewer unused seats.
  const { id: tableId } = await get(
    'SELECT id FROM hut_table WHERE table_set_id = $1 AND table_number = 2', [target.tableSetId],
  );
  await chooseBookingDay(page, target.date);
  await button(page, 'One more').click();
  await assertReaderState(await selectBookingMenu(page, target), null);
  const review = dialog(page, 'Check your booking');
  await button(bookingSummary(page), 'Review booking').click();
  await expect(review).toBeVisible();
  await expect(review.getByText(timeRange(target), { exact: true })).toBeVisible();
  await expect(review.getByText('2 at table 2', { exact: true })).toBeVisible();
  await assertReaderState(chosenMenu(review), null);

  confirmationMail.recipient = user.email;
  const [confirmed] = await Promise.all([
    responseFor(page, '/api/bookings', 'POST'), button(review, 'Confirm booking').click(),
  ]);
  await expectStatus(confirmed, 201);
  expect(confirmed.request().postDataJSON()).toMatchObject({
    slotId: target.slotId, partySize: 2, tables: [{ tableNumber: 2, seats: 2 }],
  });
  const { id } = await confirmed.json();
  const ticket = page.getByRole('region', { name: 'Table booked', exact: true });
  await expect(ticket.getByText(dayName(target.date), { exact: true })).toBeVisible();
  await expect(ticket.getByText(target.startsAt, { exact: true })).toBeVisible();
  await expect(ticket.getByText(`until ${target.endsAt}`, { exact: true })).toBeVisible();
  await expect(ticket.getByText('in your party').locator('..').getByText('2', { exact: true })).toBeVisible();
  await expect(ticket.getByText('table 2', { exact: true })).toBeVisible();
  await assertReaderState(chosenMenu(ticket), null, { empty: noMenuForBooking });

  const list = await navigateToBookings(page);
  expect(list.find((booking) => booking.id === id)).toMatchObject({
    slotId: target.slotId, date: target.date, startsAt: target.startsAt, endsAt: target.endsAt,
    partySize: 2, tables: [{ tableNumber: 2, seats: 2 }], menu: null,
  });
  await assertBookingCard(page, id, target, 2, 2);
  await assertReaderState(bookingMenu(page, id), null, { empty: noMenuForBooking });
  const saved = await bookingSnapshot(id);
  expect(saved.booking).toMatchObject({ hiker_id: user.id, slot_id: target.slotId, party_size: 2, cancelled_at: null });
  expect(saved.tables).toMatchObject([{ hut_table_id: tableId, seat_count: 2 }]);
});
