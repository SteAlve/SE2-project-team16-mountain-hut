// Issue #284: an address that is not a page shows "Page not found" (docs/mockups/page-not-found).
// Nobody logged in, then a hiker, an employee and the warden, each with a real account and login:
// the button of the role, the navbar with no page highlighted, the page the button really opens.
// Every case of the button is in client/test/pageNotFound.test.js, the 404 of the server (and the
// encoded addresses) in server/test/api/clientPages.test.js: here only one or two per role.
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
const { close, get, run } = await import('../../server/src/dao/db.js');
const users = await import('../../server/src/dao/users.js');
const { hash } = await import('../../server/src/passwordHasher.js');

const password = 'quota-e2e-404';
const desktop = { width: 1280, height: 800 };
const phone = { width: 390, height: 844 };

const content = (page) => page.getByRole('main');
const heading = (page, name) => page.getByRole('heading', { name, exact: true });
const goTo = (page, label) => content(page).getByRole('link', { name: `Go to ${label}`, exact: true });
// "or go to The hut", under the button: not the link of the navbar with the same name.
const hutLink = (page) => content(page).getByRole('link', { name: 'The hut', exact: true });
const navbar = (page) => page.getByRole('navigation', { name: 'Pages', exact: true });
const highlighted = (page) => navbar(page).locator('[aria-current="page"]');

async function expectNotFound(page, address) {
  await expect(heading(page, 'Page not found')).toBeVisible();
  await expect(content(page).getByText(`There is no page at ${address}.`)).toBeVisible();
  // No redirect: the address stays, so it can be corrected.
  await expect(page).toHaveURL((url) => `${url.pathname}${url.search}` === address);
}

base.describe('nobody logged in', () => {
  base('an old link shows Page not found at the address that was typed (screen 3)', async ({ page }) => {
    await page.goto('/hikes/999');

    await expectNotFound(page, '/hikes/999');
    await expect(content(page).getByText('The link may be mistyped or out of date.')).toBeVisible();
    // The button already goes to The hut: no link under it.
    await expect(content(page).getByText('or go to')).toHaveCount(0);
    await expect(highlighted(page)).toHaveCount(0);

    await goTo(page, 'The hut').click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: /A table waits/ })).toBeVisible();
  });

  base('an address under a public page leads back to it, with the link to The hut', async ({ page }) => {
    await page.goto('/book/old-link?date=2027-07-17');

    await expectNotFound(page, '/book/old-link?date=2027-07-17');
    await expect(hutLink(page)).toBeVisible();

    await goTo(page, 'Book a table').click();

    await expect(page).toHaveURL(/\/book$/);
    await expect(heading(page, 'Book a table')).toBeVisible();
    await expect(highlighted(page)).toHaveText('Book a table');

    await page.goBack();
    await expect(heading(page, 'Page not found')).toBeVisible();
    await hutLink(page).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: /A table waits/ })).toBeVisible();
  });
});

const test = base.extend({
  scenario: async ({ browser, baseURL }, use) => {
    const f = { browser, baseURL, contexts: [], userIds: [] };
    try {
      await use(f);
    } finally {
      try {
        await Promise.all(f.contexts.map((context) => context.close()));
      } finally {
        await run('DELETE FROM app_user WHERE id = ANY($1::int[])', [f.userIds]);
      }
    }
  },
});

test.describe('logged in', () => {
  test.beforeAll(async () => {
    expect(e2eUrl, 'Set E2E_DATABASE_URL to a dedicated PostgreSQL database').toBeTruthy();
    expect(config.databaseUrl === e2eUrl, 'The fixture and server must use E2E_DATABASE_URL').toBe(true);
    const database = (url) => decodeURIComponent(new URL(url).pathname.slice(1));
    const name = database(e2eUrl);
    expect(name).toBeTruthy();
    expect(name, 'Use an E2E database distinct from development').not.toBe('mountain_hut');
    for (const url of developmentUrls) {
      expect(name, 'Use an E2E database distinct from the configured development database').not.toBe(database(url));
    }
    expect(await get('SELECT current_database() AS name')).toEqual({ name });
  });

  test.afterAll(async () => { await close(); });

  async function session(f, role, viewport = desktop) {
    const context = await f.browser.newContext({
      baseURL: f.baseURL, viewport, isMobile: viewport === phone, hasTouch: viewport === phone,
    });
    f.contexts.push(context);
    const page = await context.newPage();
    const user = await users.insert({
      firstName: 'Lost', lastName: role, email: `e2e-404-${randomUUID()}@example.com`,
      phone: null, role, passwordHash: await hash(password),
    });
    f.userIds.push(user.id);
    await page.goto('/login');
    await page.getByLabel('Email', { exact: true }).fill(user.email);
    await page.getByRole('textbox', { name: 'Password', exact: true }).fill(password);
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
    await expect(page).toHaveURL(role === 'HIKER' ? /\/book$/ : /\/slots$/);
    return page;
  }

  test('a hiker on an old link goes to My hikes (screen 1)', async ({ scenario }) => {
    const page = await session(scenario, 'HIKER');
    await page.goto('/hikes/999');

    await expectNotFound(page, '/hikes/999');
    await expect(highlighted(page)).toHaveCount(0);
    await expect(content(page).getByText('or go to The hut')).toBeVisible();

    await goTo(page, 'My hikes').click();

    await expect(page).toHaveURL(/\/hikes$/);
    await expect(heading(page, 'My hikes')).toBeVisible();
    await expect(highlighted(page)).toHaveText('My hikes');
  });

  test('a hiker under My bookings goes back to it', async ({ scenario }) => {
    const page = await session(scenario, 'HIKER');
    await page.goto('/bookings/12');

    await expectNotFound(page, '/bookings/12');

    await goTo(page, 'My bookings').click();

    await expect(page).toHaveURL(/\/bookings$/);
    await expect(heading(page, 'My bookings')).toBeVisible();
    await expect(highlighted(page)).toHaveText('My bookings');
  });

  // The router decodes each part of the address, and the button and the server read it the same way.
  test('an encoded address is read as the router reads it', async ({ scenario }) => {
    const page = await session(scenario, 'HIKER');

    await page.goto('/%68ikes');
    await expect(heading(page, 'My hikes')).toBeVisible();

    await page.goto('/%68ikes/999');
    await expectNotFound(page, '/%68ikes/999');
    await expect(goTo(page, 'My hikes')).toBeVisible();
  });

  for (const role of ['EMPLOYEE', 'WARDEN']) {
    test(`the ${role.toLowerCase()} on an address of the hikers goes to Slots & tables (screen 2)`, async ({ scenario }) => {
      const page = await session(scenario, role);
      await page.goto('/hikes/999');

      await expectNotFound(page, '/hikes/999');
      await expect(highlighted(page)).toHaveCount(0);
      await expect(hutLink(page)).toBeVisible();

      await goTo(page, 'Slots & tables').click();

      await expect(page).toHaveURL(/\/slots$/);
      await expect(heading(page, 'Slots & tables')).toBeVisible();
      await expect(highlighted(page)).toHaveText('Slots & tables');
    });
  }

  test('the warden under Active hikes goes back to it', async ({ scenario }) => {
    const page = await session(scenario, 'WARDEN');
    await page.goto('/hikes/active/5');

    await expectNotFound(page, '/hikes/active/5');

    await goTo(page, 'Active hikes').click();

    await expect(page).toHaveURL(/\/hikes\/active$/);
    await expect(heading(page, 'Active hikes')).toBeVisible();
    await expect(highlighted(page)).toHaveText('Active hikes');
  });

  // Phone screen 1: a long address wraps and the page never scrolls sideways.
  test('on a phone a long address wraps inside the page', async ({ scenario }) => {
    const page = await session(scenario, 'HIKER', phone);
    const address = `/hikes/${'an-old-link-from-an-email-'.repeat(6)}999`;
    await page.goto(address);

    await expectNotFound(page, address);
    const box = await content(page).getByText(address, { exact: true }).boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(phone.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(phone.width);

    await page.getByRole('button', { name: 'Open menu', exact: true }).click();
    await expect(highlighted(page)).toHaveCount(0);
    await page.keyboard.press('Escape');

    await goTo(page, 'My hikes').click();

    await expect(page).toHaveURL(/\/hikes$/);
    await expect(heading(page, 'My hikes')).toBeVisible();
  });
});
