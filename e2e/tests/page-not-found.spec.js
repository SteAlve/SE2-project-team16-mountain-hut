// Issue #284: an address that is not a page shows "Page not found" (docs/mockups/page-not-found).
// Nobody logged in, so no fixture is needed: the button of a logged-in user is covered by
// client/test/pageNotFound.test.js, the 404 of the server by server/test/api/clientPages.test.js.
import { expect, test } from '@playwright/test';

test('an old link shows Page not found at the address that was typed (screen 3)', async ({ page }) => {
  await page.goto('/hikes/999');

  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await expect(page.getByText('There is no page at /hikes/999.')).toBeVisible();
  await expect(page.getByText('The link may be mistyped or out of date.')).toBeVisible();
  // No redirect: the address stays, so it can be corrected.
  await expect(page).toHaveURL(/\/hikes\/999$/);
  // The button already goes to The hut: no link under it.
  await expect(page.getByText('or go to')).toHaveCount(0);

  await page.getByRole('link', { name: 'Go to The hut' }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: /A table waits/ })).toBeVisible();
});

test('an address under a public page leads back to it, with the link to The hut', async ({ page }) => {
  await page.goto('/book/old-link?date=2027-07-17');

  await expect(page.getByText('There is no page at /book/old-link?date=2027-07-17.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to Book a table' })).toBeVisible();

  await page.getByRole('link', { name: 'The hut', exact: true }).last().click();

  await expect(page).toHaveURL(/\/$/);
});
