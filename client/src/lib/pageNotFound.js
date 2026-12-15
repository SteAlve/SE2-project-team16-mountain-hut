/**
 * LIB: where the "Page not found" page sends the user (issue #284, docs/mockups/page-not-found).
 *   1. The navbar page of the role whose address the wrong one starts with, at a "/":
 *      /hikes/999 -> My hikes for a hiker. The hut ("/") does not count, every address starts with it.
 *   2. Otherwise the start page of the role, as after login.
 *   3. Nobody logged in: the same with the public pages, otherwise The hut.
 * The router of the client ignores case and a final "/", so this does too.
 */
import { NAV_PAGES, PAGES, START_PAGE, VISITOR_PAGES } from './roles.js';

const normalise = (pathname) => pathname.toLowerCase().replace(/\/+$/, '');

export function closestPage(pathname, role) {
  const pages = role ? NAV_PAGES[role] ?? [] : VISITOR_PAGES;
  const path = normalise(pathname);
  const under = pages
    .filter(({ path: page }) => page !== PAGES.hut.path && path.startsWith(`${page}/`))
    .sort((a, b) => b.path.length - a.path.length);
  if (under.length > 0) return under[0];
  return (role && START_PAGE[role]) || PAGES.hut;
}

// The link "or go to The hut" is left out when the button already goes there.
export const showsHutLink = (page) => page.path !== PAGES.hut.path;
