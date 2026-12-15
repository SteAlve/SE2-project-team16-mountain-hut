import { describe, expect, it } from 'vitest';
import { CLIENT_PAGES, isClientPage } from '../src/clientPages.js';

describe('the pages of the client', () => {
  it('knows every page of the router', () => {
    for (const page of CLIENT_PAGES) expect(isClientPage(page)).toBe(true);
  });

  // The router of the client ignores the case and a "/" at the end: so does the server.
  it('ignores the case and a final slash, as the router does', () => {
    expect(isClientPage('/Hikes')).toBe(true);
    expect(isClientPage('/hikes/')).toBe(true);
    expect(isClientPage('/reservations/new/')).toBe(true);
    expect(isClientPage('//')).toBe(true);
  });

  // The addresses of issue #284: a page under a page, a mistyped page, an old link.
  it('does not know the other addresses', () => {
    expect(isClientPage('/hikes/999')).toBe(false);
    expect(isClientPage('/hike')).toBe(false);
    expect(isClientPage('/bookings/12')).toBe(false);
    expect(isClientPage('/reservations')).toBe(false);
    expect(isClientPage('/does-not-exist')).toBe(false);
  });
});
