// Acceptance source: docs/e2e-definitions/MH-11-view-meal-details-e2e-scenarios.md.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { expect, test as base } from '@playwright/test';

const e2eUrl = process.env.E2E_DATABASE_URL;
const serverEnv = new URL('../../server/.env', import.meta.url);
const developmentUrls = [
  process.env.DATABASE_URL === e2eUrl ? undefined : process.env.DATABASE_URL,
  existsSync(serverEnv) ? parseEnv(readFileSync(serverEnv, 'utf8')).DATABASE_URL : undefined,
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

const zone = config.hutTimeZone;
const password = 'quota-e2e-mh11';
const desktop = { width: 1280, height: 800 };
const mobile = { width: 390, height: 844 };
const noMenu = 'No menu yet';
const noMenuForBookableSlot = 'No menu yet for this time. You can still book it.';
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const dayParts = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short',
});
const dayName = (date) => {
  const { weekday, day, month } = Object.fromEntries(dayParts.formatToParts(
    new Date(`${date}T12:00:00Z`),
  ).map(({ type, value }) => [type, value]));
  return `${weekday} ${day} ${month}`;
};
const timeRange = (meal) => `${meal.startsAt} – ${meal.endsAt}`;
const dayRadio = (page, date) => page.getByRole('radiogroup', { name: 'Day', exact: true })
  .getByRole('radio', { name: dayName(date), exact: true });
const times = (page) => page.getByRole('radiogroup', { name: 'Time', exact: true });
const card = (page, meal) => times(page).getByRole('group', { name: new RegExp(`^${timeRange(meal)} `) });
const radio = (page, meal) => card(page, meal).getByRole('radio');
const preview = (page, meal) => card(page, meal).getByRole('paragraph');
const showMenu = (page, meal) => button(card(page, meal), 'Show menu');
const selectedRadio = (page) => times(page).getByRole('radio', { checked: true });
const party = (page) => page.getByRole('spinbutton', { name: 'How many people', exact: true });
const summary = (page) => page.getByRole('complementary', { name: 'Your booking', exact: true });
const chosenMenu = (scope) => scope.getByRole('region', { name: 'Menu of the chosen time', exact: true });
const reviewBooking = (page) => button(page, 'Review booking');
const answer = (page) => page.getByRole('status', { name: 'Table availability', exact: true });
const reader = (page) => page.getByRole('dialog', { name: 'Menu', exact: true });
const wholeMenu = (dialog) => dialog.getByRole('group', { name: 'The whole menu', exact: true });

async function unusedDay() {
  const unused = await get(`
    SELECT ($1::date + offset_days)::text AS day
    FROM generate_series(4, 13) AS offsets(offset_days)
    WHERE NOT EXISTS (SELECT 1 FROM slot WHERE service_date = $1::date + offset_days)
    ORDER BY offset_days LIMIT 1
  `, [clock.today(zone)]);
  expect(unused, 'An unused service day inside the hiker day strip').toBeTruthy();
  return unused.day;
}

const test = base.extend({
  scenario: async ({ browser, baseURL }, use) => {
    const f = {
      token: randomUUID().slice(0, 8), browser, baseURL, contexts: [], slotIds: [], setIds: [], userIds: [],
    };
    try {
      f.date = await unusedDay();
      await use(f);
    } finally {
      try {
        await Promise.all(f.contexts.map((context) => context.close()));
      } finally {
        await inTransaction(async () => {
          await run('DELETE FROM booking WHERE slot_id = ANY($1::int[]) OR hiker_id = ANY($2::int[])',
            [f.slotIds, f.userIds]);
          await run('DELETE FROM slot WHERE id = ANY($1::int[])', [f.slotIds]);
          await run('DELETE FROM hut_table WHERE table_set_id = ANY($1::int[])', [f.setIds]);
          await run('DELETE FROM table_set WHERE id = ANY($1::int[])', [f.setIds]);
          await run('DELETE FROM app_user WHERE id = ANY($1::int[])', [f.userIds]);
        });
      }
    }
  },
});

test.beforeAll(async () => {
  expect(e2eUrl, 'Set E2E_DATABASE_URL to a dedicated PostgreSQL database').toBeTruthy();
  expect(config.databaseUrlVariable).toBe('DATABASE_URL');
  expect(config.databaseUrl === e2eUrl, 'The fixture and server must use E2E_DATABASE_URL').toBe(true);
  const database = (url) => decodeURIComponent(new URL(url).pathname.slice(1));
  const name = database(e2eUrl);
  expect(name).toBeTruthy();
  expect(name, 'Use an E2E database distinct from development').not.toBe('mountain_hut');
  for (const url of developmentUrls) {
    expect(name, 'Use an E2E database distinct from the configured development database').not.toBe(database(url));
  }
  expect(await get(`
    SELECT current_database() AS name, EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'slot' AND column_name = 'menu'
    ) AS "menuMigrated"
  `)).toEqual({ name, menuMigrated: true });
});

test.afterAll(async () => { await close(); });

async function account(f, role) {
  const user = await users.insert({
    firstName: 'Meal', lastName: 'Fixture', email: `e2e-mh11-${randomUUID()}@example.com`,
    phone: null, role, passwordHash: await hash(password),
  });
  f.userIds.push(user.id);
  return user;
}

async function session(f, role, phone = false) {
  const context = await f.browser.newContext({
    baseURL: f.baseURL, timezoneId: zone, locale: 'en-GB',
    viewport: phone ? mobile : desktop, isMobile: phone, hasTouch: phone,
  });
  f.contexts.push(context);
  const page = await context.newPage();
  if (role) {
    const user = await account(f, role);
    await page.goto('/login');
    await page.getByLabel('Email', { exact: true }).fill(user.email);
    await page.getByRole('textbox', { name: 'Password', exact: true }).fill(password);
    await button(page, 'Log in').click();
    await expect(page).toHaveURL(role === 'HIKER' ? /\/book$/ : /\/slots$/);
  }
  return { page, api: context.request };
}

async function meal(f, {
  date = f.date, startsAt = '12:00', endsAt = '13:00', capacity = 8, tableNumber = 1, occupied = 0, menu = null,
} = {}) {
  const tableSetId = await tableSets.insert({
    name: `MH-11 ${f.token} ${date} ${startsAt}`,
    tables: [{ tableNumber, capacity }],
  });
  f.setIds.push(tableSetId);
  const created = await slots.insert({ serviceDate: date, startsAt, endsAt, tableSetId });
  expect(created, `Create fixture slot ${date} ${startsAt}`).not.toBeNull();
  const { slotId } = created;
  f.slotIds.push(slotId);
  if (menu !== null) await run('UPDATE slot SET menu = $2, menu_saved_at = now() WHERE id = $1', [slotId, menu]);
  if (occupied > 0) {
    const owner = await account(f, 'HIKER');
    const { id: tableId } = await get('SELECT id FROM hut_table WHERE table_set_id = $1', [tableSetId]);
    await bookings.createWithTableAssignments({
      hikerId: owner.id, slotId, partySize: occupied, requirements: [],
      tableAssignments: [{ tableId, seatCount: occupied }],
    });
  }
  return { date, startsAt, endsAt, slotId, freeSeats: capacity - occupied };
}

const secondTime = { startsAt: '13:30', endsAt: '14:30' };
const thirdTime = { startsAt: '15:00', endsAt: '16:00' };

async function reservationState(f, api) {
  const response = await api.get('/api/slots');
  expect(response.status()).toBe(200);
  const freeSeats = (await response.json()).filter(({ slotId }) => f.slotIds.includes(slotId))
    .map(({ slotId, freeSeats: seats }) => ({ slotId, seats }));
  expect(freeSeats).toHaveLength(f.slotIds.length);
  const reservations = await all(`
    SELECT b.*, ARRAY(SELECT to_json(bt) FROM booking_table bt WHERE bt.booking_id = b.id ORDER BY bt.hut_table_id)
      AS tables
    FROM booking b WHERE b.slot_id = ANY($1::int[]) OR b.hiker_id = ANY($2::int[])
    ORDER BY b.id
  `, [f.slotIds, f.userIds]);
  return { freeSeats, reservations };
}

async function chooseDay(page, date) {
  await dayRadio(page, date).click();
  await expect(dayRadio(page, date)).toHaveAttribute('aria-checked', 'true');
}

async function chooseSlot(page, target) {
  await radio(page, target).click();
  await expect(radio(page, target)).toHaveAttribute('aria-checked', 'true');
}

async function setParty(page, size) {
  await party(page).fill(String(size));
  await party(page).press('Tab');
  await expect(party(page)).toHaveValue(String(size));
}

async function pickTime(page, label, hour) {
  await button(page, label).click();
  const picker = page.getByRole('dialog', { name: `Choose ${label.toLowerCase()} time`, exact: true });
  await picker.getByLabel(`${label} hour`).selectOption(hour);
  await picker.getByLabel(`${label} minute`).selectOption('00');
  await button(picker, 'Done').click();
  await expect(picker).toBeHidden();
}

async function publicSearch(page, date, size) {
  await page.goto('/');
  await page.getByLabel('Day', { exact: true }).fill(date);
  await page.getByLabel('People', { exact: true }).fill(String(size));
  await pickTime(page, 'From', '11');
  await pickTime(page, 'To', '16');
  await button(page, 'Check availability').click();
  await expect(page).toHaveURL(/\/book\?/);
  expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({
    date, people: String(size), from: '11:00', to: '16:00',
  });
  await expect(dayRadio(page, date)).toHaveAttribute('aria-checked', 'true');
  await assertVisitor(page);
}

async function assertVisitor(page) {
  expect((await page.context().cookies()).some(({ name }) => name === 'sid')).toBe(false);
  await expect(page.getByRole('heading', { name: 'Book a table', level: 1 })).toBeVisible();
}

function exactPreview(menu) {
  return menu === null ? noMenu : menu.flat;
}

const shortMenu = (text) => ({ menu: text, flat: text, lines: [text] });
function longMenu(token) {
  const title = `Ridge supper ${token}`;
  const starter = `Starter ${token}`;
  const sub = `Barley and herbs ${token}`;
  const second = `Pear cake ${token}`;
  const extras = Array.from({ length: 38 }, (_, index) => `Course ${index + 1} with mountain herbs`);
  const ending = `Final tea ${token}`;
  const lines = [title, starter, sub, second, ...extras, ending];
  return {
    title, starter, sub, second, ending, lines,
    flat: lines.join(' · '),
    menu: [`**${title}**`, `- *${starter}*`, `  - ${sub}`, `- ${second}`, ...extras, ending].join('\n'),
  };
}

async function assertCardPreview(page, target, menu, clipped = false) {
  const words = preview(page, target);
  await expect(words).toHaveText(exactPreview(menu));
  await expect(words).toBeVisible();
  await expect(words.locator('strong, b, em, i, ul, ol, li')).toHaveCount(0);
  // A clamped paragraph still exposes its entire text to locators. Measure the rendered box.
  await expect.poll(() => words.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      overflow: element.scrollHeight > element.clientHeight + 1,
      lines: Math.round(element.clientHeight / parseFloat(style.lineHeight)),
      clamp: style.webkitLineClamp,
      clipsText: style.overflowY === 'hidden',
    };
  })).toMatchObject(clipped
    ? { overflow: true, lines: 3, clamp: '3', clipsText: true }
    : { overflow: false });
  if (clipped) await expect(showMenu(page, target)).toBeVisible();
  else await expect(showMenu(page, target)).toHaveCount(0);
}

async function assertMenuText(scope, menu) {
  const lines = scope.locator('p, li > span');
  await expect(lines).toHaveText(menu.lines);
  if (menu.title) {
    await expect(scope.locator('strong')).toHaveText(menu.title);
    await expect(scope.locator('em')).toHaveText(menu.starter);
    const topList = scope.getByRole('list').filter({ hasText: menu.second });
    const items = topList.locator(':scope > li');
    await expect(items).toHaveCount(2);
    await expect(items.first().locator(':scope > ul > li')).toHaveText(menu.sub);
    await expect(items.last()).toHaveText(menu.second);
  }
}

async function assertSeparateActions(page, target) {
  const interactive = 'button, a[href], input, select, textarea, [role="button"], [role="radio"]';
  for (const control of [radio(page, target), showMenu(page, target)]) {
    await expect(control.locator(interactive)).toHaveCount(0);
    expect(await control.evaluate((element, selector) => Boolean(element.parentElement.closest(selector)), interactive))
      .toBe(false);
  }
}

async function openMenu(page, target, label, keyboardFrom) {
  const trigger = showMenu(page, target);
  if (keyboardFrom) {
    await keyboardFrom.focus();
    await page.keyboard.press('Tab');
    await expect(trigger).toBeFocused();
    await page.keyboard.press('Enter');
  } else {
    await trigger.click();
  }
  const dialog = reader(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(`${dayName(target.date)} · ${timeRange(target)} · ${label}`, { exact: true }))
    .toBeVisible();
  return dialog;
}

async function closeMenu(page, target) {
  await button(reader(page), 'Close').click();
  await expect(reader(page)).toBeHidden();
  await expect(showMenu(page, target)).toBeFocused();
}

async function assertSelection(page, target) {
  if (target) {
    await expect(selectedRadio(page)).toHaveCount(1);
    await expect(radio(page, target)).toHaveAttribute('aria-checked', 'true');
  } else {
    await expect(selectedRadio(page)).toHaveCount(0);
  }
}

async function assertDesktopSummary(page, target, size) {
  const details = summary(page);
  await expect(details.getByText(dayName(target.date), { exact: true })).toBeVisible();
  await expect(details.getByText(timeRange(target), { exact: true })).toBeVisible();
  await expect(details.getByRole('definition').filter({ hasText: new RegExp(`^${size}$`) })).toBeVisible();
}


for (const role of ['hiker', 'visitor']) {
  test(`S1 — ${role} compares the menus and seats of three times before selecting`, async ({ scenario: f }) => {
    const menus = ['Barley', 'Polenta', 'Risotto'].map((dish) => shortMenu(`${dish} ${f.token}`));
    const a = await meal(f, { capacity: 4, menu: menus[0].menu });
    const b = await meal(f, { ...secondTime, capacity: 6, menu: menus[1].menu });
    const c = await meal(f, { ...thirdTime, capacity: 9, menu: menus[2].menu });
    const { page, api } = await session(f, role === 'hiker' ? 'HIKER' : null);
    const before = await reservationState(f, api);
    expect(before.freeSeats).toEqual([a, b, c].map(({ slotId, freeSeats }) => ({ slotId, seats: freeSeats })));
    if (role === 'visitor') await publicSearch(page, f.date, 3);
    else {
      await chooseDay(page, f.date);
      await setParty(page, 3);
    }

    await expect(dayRadio(page, f.date)).toHaveAttribute('aria-checked', 'true');
    await expect(party(page)).toHaveValue('3');
    await assertSelection(page, null);
    await expect(times(page).getByRole('radio')).toHaveCount(3);
    for (const [index, target] of [a, b, c].entries()) {
      await expect(radio(page, target)).toHaveAccessibleName(`${timeRange(target)} ${target.freeSeats} seats free`);
      await assertCardPreview(page, target, menus[index]);
      for (const other of menus.filter((_, n) => n !== index)) {
        await expect(card(page, target)).not.toContainText(other.flat);
      }
    }
    if (role === 'visitor') await assertVisitor(page);
    expect(await reservationState(f, api)).toEqual(before);
  });
}

test('S2 — short and long previews and width-dependent clipping of one formatted menu', async ({ scenario: f }) => {
  const small = shortMenu(`Pears ${f.token}`);
  const large = longMenu(`${f.token}-long`);
  const title = `Ridge ${f.token}`;
  const responsive = {
    menu: `**${title}**\n- *Starters*\n  - Barley soup with garden herbs\n- Pear tart with vanilla cream`,
    flat: `${title} · Starters · Barley soup with garden herbs · Pear tart with vanilla cream`,
  };
  const a = await meal(f, { menu: small.menu });
  const b = await meal(f, { ...secondTime, menu: large.menu });
  const c = await meal(f, { ...thirdTime, menu: responsive.menu });
  const { page } = await session(f, 'HIKER');
  await chooseDay(page, f.date);
  await page.evaluate(() => document.fonts.ready);

  await assertCardPreview(page, a, small);
  await assertCardPreview(page, b, large, true);
  await assertCardPreview(page, c, responsive);
  await assertSeparateActions(page, b);

  await page.setViewportSize(mobile);
  await assertCardPreview(page, c, responsive, true);
  await assertCardPreview(page, a, small);
});

for (const phone of [false, true]) {
  test(`S3 — full formatted menu is reachable by ${phone ? 'pointer on mobile' : 'keyboard on desktop'}`, async ({ scenario: f }) => {
    const sample = longMenu(`${f.token}-target`);
    const comparison = shortMenu(`Other soup ${f.token}`);
    const target = await meal(f, { menu: sample.menu });
    await meal(f, { ...secondTime, menu: comparison.menu });
    const { page } = await session(f, phone ? null : 'HIKER', phone);
    if (phone) await publicSearch(page, f.date, 2);
    else await chooseDay(page, f.date);
    await assertCardPreview(page, target, sample, true);
    await assertSeparateActions(page, target);
    const dialog = await openMenu(page, target, '8 seats free', phone ? null : radio(page, target));
    const content = wholeMenu(dialog);
    await assertMenuText(content, sample);
    await expect(dialog).not.toContainText(comparison.flat);
    await expect(content.getByText(sample.title, { exact: true })).toBeInViewport();
    const ending = content.getByText(sample.ending, { exact: true });
    await expect(ending).not.toBeInViewport();
    if (phone) {
      const menuBox = await content.boundingBox();
      const actionsTop = (await button(dialog, 'Choose this time').boundingBox()).y;
      const visibleHeight = Math.min(menuBox.height, actionsTop - menuBox.y);
      const swipeDistance = Math.floor(visibleHeight / 2);
      expect(swipeDistance, 'The visible menu has room for an upward swipe').toBeGreaterThan(0);
      const x = Math.round(menuBox.x + menuBox.width / 2);
      const y = Math.round(menuBox.y + visibleHeight * 0.75);
      const touch = await page.context().newCDPSession(page);
      try {
        // Repeat upward swipes inside the visible menu, above the fixed sheet actions.
        for (let distance = 0; distance < menuBox.height; distance += swipeDistance) {
          await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
          for (const fraction of [0.25, 0.5, 0.75, 1]) {
            await touch.send('Input.dispatchTouchEvent', {
              type: 'touchMove', touchPoints: [{ x, y: Math.round(y - swipeDistance * fraction) }],
            });
          }
          await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        }
      } finally {
        await touch.detach();
      }
    } else {
      await content.focus();
      await page.keyboard.press('End');
    }
    await expect(ending).toBeInViewport(phone ? { ratio: 1 } : undefined);
    await expect(button(dialog, 'Close')).toBeInViewport();
    await expect(button(dialog, 'Choose this time')).toBeInViewport();
    await expect(button(dialog, 'Choose this time')).toBeEnabled();
    if (phone) await button(dialog, 'Choose this time').tap({ trial: true });
    await expect(dialog.getByRole('button', { name: /^(Edit menu|Delete menu|Write the menu)$/ })).toHaveCount(0);
    await closeMenu(page, target);
    if (phone) await assertVisitor(page);
  });
}

for (const selected of [false, true]) {
  test(`S4 — closing another menu preserves ${selected ? 'the public selection and search' : 'an empty hiker selection'}`, async ({ scenario: f }) => {
    const first = longMenu(`${f.token}-A`);
    const second = longMenu(`${f.token}-B`);
    const a = await meal(f, { menu: first.menu });
    const b = await meal(f, { ...secondTime, menu: second.menu });
    const { page, api } = await session(f, selected ? null : 'HIKER');
    const before = await reservationState(f, api);
    if (selected) {
      await publicSearch(page, f.date, 3);
      await chooseSlot(page, a);
      await expect(reviewBooking(page)).toBeEnabled();
    } else {
      await chooseDay(page, f.date);
      await setParty(page, 3);
    }
    const selectedBefore = selected ? a : null;
    await assertSelection(page, selectedBefore);
    const searchBefore = page.url();
    const dialog = await openMenu(page, b, '8 seats free');
    await assertMenuText(wholeMenu(dialog), second);
    await assertSelection(page, selectedBefore);
    await closeMenu(page, b);
    await assertSelection(page, selectedBefore);
    await expect(dayRadio(page, f.date)).toHaveAttribute('aria-checked', 'true');
    await expect(party(page)).toHaveValue('3');
    await expect(page).toHaveURL(searchBefore);

    if (selected) {
      await assertDesktopSummary(page, a, 3);
      await assertMenuText(chosenMenu(summary(page)), first);
      await expect(chosenMenu(summary(page))).not.toContainText(second.title);
      await expect(summary(page).getByText('3 at table 1', { exact: true })).toBeVisible();
      // The public search parameters are also restored when the user returns to the search form.
      await button(page, 'Change day or time').click();
      await expect(page.getByLabel('Day', { exact: true })).toHaveValue(f.date);
      await expect(page.getByLabel('People', { exact: true })).toHaveValue('3');
      expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({ from: '11:00', to: '16:00' });
    } else {
      await expect(chosenMenu(summary(page))).toHaveCount(0);
      await expect(reviewBooking(page)).toBeDisabled();
    }
    expect(await reservationState(f, api)).toEqual(before);
  });
}

for (const phone of [false, true]) {
  test(`S5 — Choose this time switches A to B for a ${phone ? 'mobile visitor' : 'desktop hiker'}`, async ({ scenario: f }) => {
    const first = shortMenu(`Lunch A ${f.token}`);
    const second = longMenu(`${f.token}-B`);
    const a = await meal(f, { capacity: 6, tableNumber: 1, menu: first.menu });
    const b = await meal(f, { ...secondTime, capacity: 7, tableNumber: 2, menu: second.menu });
    const { page, api } = await session(f, phone ? null : 'HIKER', phone);
    const before = await reservationState(f, api);
    if (phone) await publicSearch(page, f.date, 3);
    else {
      await chooseDay(page, f.date);
      await setParty(page, 3);
    }
    await chooseSlot(page, a);
    if (phone) await expect(answer(page).getByText('3 at table 1', { exact: true })).toBeVisible();

    const dialog = await openMenu(page, b, '7 seats free');
    await assertMenuText(wholeMenu(dialog), second);
    await assertSelection(page, a);
    await button(dialog, 'Choose this time').click();
    await expect(dialog).toBeHidden();
    await assertSelection(page, b);
    await expect(radio(page, b)).toHaveAccessibleName(`${timeRange(b)} 7 seats free`);
    await expect(party(page)).toHaveValue('3');
    await expect(dayRadio(page, f.date)).toHaveAttribute('aria-checked', 'true');
    const menu = chosenMenu(page);
    if (phone) {
      await expect(summary(page)).toBeHidden();
      await expect(page.getByText(`${dayName(f.date)} · ${b.startsAt} · 3`, { exact: true })).toBeVisible();
      await expect(button(menu, 'Show menu')).toHaveAttribute('aria-expanded', 'false');
      await button(menu, 'Show menu').click();
      await expect(button(menu, 'Hide menu')).toHaveAttribute('aria-expanded', 'true');
      await expect(answer(page).getByText('Available', { exact: true })).toBeVisible();
      await expect(answer(page).getByText('3 at table 2', { exact: true })).toBeVisible();
      await assertVisitor(page);
    } else {
      await assertDesktopSummary(page, b, 3);
    }
    await assertMenuText(menu.getByRole('group', { name: 'Menu', exact: true }), second);
    await expect(menu).not.toContainText(first.flat);
    await expect(reviewBooking(page)).toBeEnabled();

    if (!phone) {
      const review = page.getByRole('dialog', { name: 'Check your booking', exact: true });
      const [seating] = await Promise.all([
        page.waitForResponse((response) =>
          new URL(response.url()).pathname === `/api/slots/${b.slotId}/seating` && response.request().method() === 'GET'),
        reviewBooking(page).click(),
      ]);
      expect(seating.status()).toBe(200);
      await expect(review.getByText(timeRange(b), { exact: true })).toBeVisible();
      await expect(review.getByRole('definition').filter({ hasText: /^3$/ })).toBeVisible();
      await expect(review.getByText('3 at table 2', { exact: true })).toBeVisible();
      await assertMenuText(chosenMenu(review).getByRole('group', { name: 'Menu', exact: true }), second);
      await expect(chosenMenu(review)).not.toContainText(first.flat);
      await button(review, 'Back').click();
      await expect(review).toBeHidden();
      await assertSelection(page, b);
    }
    expect(await reservationState(f, api)).toEqual(before);
  });
}

test('S6 — switching to a slot without a menu preserves booking eligibility', async ({ scenario: f }) => {
  const sample = shortMenu(`Soup from A ${f.token}`);
  const a = await meal(f, { menu: sample.menu });
  const b = await meal(f, { ...secondTime, capacity: 5 });
  const { page, api } = await session(f, 'HIKER');
  const before = await reservationState(f, api);
  await chooseDay(page, f.date);
  await setParty(page, 3);
  await assertCardPreview(page, a, sample);
  await assertCardPreview(page, b, null);
  await expect(card(page, b)).not.toContainText(sample.flat);

  const menu = chosenMenu(summary(page));
  await chooseSlot(page, a);
  await expect(menu.getByText(sample.flat, { exact: true })).toBeVisible();
  await chooseSlot(page, b);
  await assertDesktopSummary(page, b, 3);
  await expect(radio(page, b)).toHaveAccessibleName(`${timeRange(b)} 5 seats free`);
  await expect(menu.getByText(noMenuForBookableSlot, { exact: true })).toBeVisible();
  await expect(menu).not.toContainText(sample.flat);
  await expect(button(menu, 'Show menu')).toHaveCount(0);
  await expect(reviewBooking(page)).toBeEnabled();
  await chooseSlot(page, a);
  await expect(menu.getByText(sample.flat, { exact: true })).toBeVisible();
  await expect(menu).not.toContainText(noMenu);
  expect(await reservationState(f, api)).toEqual(before);
});

for (const variant of [
  { name: 'signed-in hiker with too few seats', phone: false, occupied: 3 },
  { name: 'mobile visitor with too few seats', phone: true, occupied: 3 },
  { name: 'mobile visitor with a full slot', phone: true, occupied: 8 },
]) {
  test(`S7 — an unavailable menu stays readable for a ${variant.name}`, async ({ scenario: f }) => {
    const { phone, occupied } = variant;
    const comparison = shortMenu(`Available lunch ${f.token}`);
    const sample = longMenu(`${f.token}-unavailable`);
    const a = await meal(f, { menu: comparison.menu });
    const b = await meal(f, { ...secondTime, occupied, menu: sample.menu });
    const { page, api } = await session(f, phone ? null : 'HIKER', phone);
    const before = await reservationState(f, api);
    const label = b.freeSeats === 0 ? 'Full' : 'Only 5 seats free';
    if (phone) {
      await publicSearch(page, f.date, 6);
      await chooseSlot(page, a);
      await expect(answer(page).getByText('Available', { exact: true })).toBeVisible();
    } else {
      await chooseDay(page, f.date);
      await setParty(page, 6);
    }
    const initial = phone ? a : null;
    await assertSelection(page, initial);
    await expect(radio(page, b)).toHaveAccessibleName(`${timeRange(b)} ${label}`);
    await assertCardPreview(page, a, comparison);
    await assertCardPreview(page, b, sample, true);
    await assertSeparateActions(page, b);
    if (phone) await expect(radio(page, b)).toBeEnabled();
    else await expect(radio(page, b)).toBeDisabled();

    const timeAId = await radio(page, a).getAttribute('id');
    const timeBId = await radio(page, b).getAttribute('id');
    const dialog = await openMenu(page, b, label, phone ? null : radio(page, a));
    await assertMenuText(wholeMenu(dialog), sample);
    // Inspect the radio DOM behind the native modal, where controls are inert.
    await expect(page.locator(`[id="${timeAId}"]`)).toHaveAttribute('aria-checked', String(phone));
    await expect(page.locator(`[id="${timeBId}"]`)).toHaveAttribute('aria-checked', 'false');
    await closeMenu(page, b);
    await assertSelection(page, initial);

    await openMenu(page, b, label);
    await expect(button(dialog, 'Choose this time')).toHaveCount(0);
    await closeMenu(page, b);
    await assertSelection(page, initial);

    if (phone) {
      await chooseSlot(page, b);
      await expect(answer(page).getByText('Not available', { exact: true })).toBeVisible();
      await assertVisitor(page);
    }
    await expect(reviewBooking(page)).toBeDisabled();
    expect(await reservationState(f, api)).toEqual(before);
  });
}

test('S8 — equal time ranges on different days follow slot IDs in both previews and dialogs', async ({ scenario: f }) => {
  const first = longMenu(`${f.token}-day1`);
  const second = longMenu(`${f.token}-day2`);
  const firstOther = shortMenu(`Side for day 1 ${f.token}`);
  const secondOther = shortMenu(`Side for day 2 ${f.token}`);
  const a = await meal(f, { menu: first.menu });
  const otherA = await meal(f, { ...secondTime, menu: firstOther.menu });
  const nextDate = await unusedDay();
  const b = await meal(f, { date: nextDate, menu: second.menu });
  const otherB = await meal(f, { ...secondTime, date: nextDate, menu: secondOther.menu });
  expect(b.slotId).not.toBe(a.slotId);
  expect(timeRange(b)).toBe(timeRange(a));
  const { page, api } = await session(f, 'HIKER');
  const before = await reservationState(f, api);

  for (const [target, sample, other, otherMenu, previous, previousOther] of [
    [a, first, otherA, firstOther, second, secondOther],
    [b, second, otherB, secondOther, first, firstOther],
    [a, first, otherA, firstOther, second, secondOther],
  ]) {
    await chooseDay(page, target.date);
    await assertCardPreview(page, target, sample, true);
    await assertCardPreview(page, other, otherMenu);
    await expect(times(page)).not.toContainText(previous.title);
    await expect(times(page)).not.toContainText(previousOther.flat);
    const dialog = await openMenu(page, target, '8 seats free');
    await assertMenuText(wholeMenu(dialog), sample);
    await expect(dialog).not.toContainText(previous.title);
    await expect(dialog).not.toContainText(otherMenu.flat);
    await closeMenu(page, target);
  }
  expect(await reservationState(f, api)).toEqual(before);
});

test('S8 — increasing party size disables a selected slot and keeps its menu', async ({ scenario: f }) => {
  const sample = longMenu(`${f.token}-seats`);
  const comparison = shortMenu(`Other lunch ${f.token}`);
  const target = await meal(f, { capacity: 3, menu: sample.menu });
  const other = await meal(f, { ...secondTime, menu: comparison.menu });
  const { page, api } = await session(f, 'HIKER');
  const before = await reservationState(f, api);
  await chooseDay(page, f.date);
  await setParty(page, 3);
  await chooseSlot(page, target);
  await expect(radio(page, target)).toHaveAccessibleName(`${timeRange(target)} 3 seats free`);
  await assertCardPreview(page, target, sample, true);
  await expect(reviewBooking(page)).toBeEnabled();

  await button(page, 'One more').click();
  await expect(party(page)).toHaveValue('4');
  await expect(radio(page, target)).toHaveAccessibleName(`${timeRange(target)} Only 3 seats free`);
  await expect(radio(page, target)).toBeDisabled();
  await assertSelection(page, null);
  await expect(reviewBooking(page)).toBeDisabled();
  await assertCardPreview(page, target, sample, true);
  await assertCardPreview(page, other, comparison);
  const dialog = await openMenu(page, target, 'Only 3 seats free');
  await assertMenuText(wholeMenu(dialog), sample);
  await expect(button(dialog, 'Choose this time')).toHaveCount(0);
  await closeMenu(page, target);
  expect(await reservationState(f, api)).toEqual(before);
});

for (const variant of [
  { name: 'assign a long menu to an empty slot', initial: null, updated: 'long' },
  { name: 'replace a long menu with a short one', initial: 'long', updated: 'short' },
  { name: 'replace a short menu with a long one', initial: 'short', updated: 'long' },
  { name: 'delete a long menu', initial: 'long', updated: null },
]) {
  test(`S8 — persisted card preview after staff ${variant.name}`, async ({ scenario: f }) => {
    const initial = variant.initial === 'long' ? longMenu(`${f.token}-old`)
      : variant.initial === 'short' ? shortMenu(`Old soup ${f.token}`) : null;
    const updated = variant.updated === 'long' ? longMenu(`${f.token}-new`)
      : variant.updated === 'short' ? shortMenu(`New tart ${f.token}`) : null;
    const comparison = shortMenu(`Comparison soup ${f.token}`);
    const target = await meal(f, { menu: initial?.menu ?? null });
    const other = await meal(f, { ...secondTime, menu: comparison.menu });
    const { page, api } = await session(f, 'HIKER');
    const staff = await session(f, 'EMPLOYEE');
    const before = await reservationState(f, api);
    await chooseDay(page, f.date);
    await assertCardPreview(page, target, initial, variant.initial === 'long');
    await assertCardPreview(page, other, comparison);

    const path = `/api/staff/slots/${target.slotId}/menu`;
    const saved = updated ? await staff.api.put(path, { data: { menu: updated.menu } }) : await staff.api.delete(path);
    expect(saved.status()).toBe(updated ? 200 : 204);
    const persisted = await api.get(`/api/slots/${target.slotId}/menu`);
    expect(persisted.status()).toBe(200);
    expect(await persisted.json()).toMatchObject({ slotId: target.slotId, menu: updated?.menu ?? null });

    await page.reload();
    await chooseDay(page, f.date);
    await assertCardPreview(page, target, updated, variant.updated === 'long');
    await assertCardPreview(page, other, comparison);
    await expect(card(page, target)).not.toContainText(exactPreview(initial));
    await expect(card(page, other)).not.toContainText(updated?.lines[0] ?? noMenu);
    if (variant.updated === 'long') {
      const dialog = await openMenu(page, target, '8 seats free');
      await assertMenuText(wholeMenu(dialog), updated);
      await expect(dialog).not.toContainText(initial?.lines[0] ?? noMenu);
      await closeMenu(page, target);
    }
    expect(await reservationState(f, api)).toEqual(before);
  });
}
