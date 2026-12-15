/**
 * LIB: where the "Page not found" page sends the user (issue #284, docs/mockups/page-not-found).
 *   1. The navbar page of the role whose address the wrong one starts with, at a "/":
 *      /hikes/999 -> My hikes for a hiker. The hut ("/") does not count, every address starts with it.
 *   2. Otherwise the start page of the role, as after login.
 *   3. Nobody logged in: the same with the public pages, otherwise The hut.
 * The address is read as the router of the client reads it (and server/src/clientPages.js too):
 * each part decoded (/%68ikes is /hikes), left as it is if its encoding is wrong, case ignored.
 */
import { NAV_PAGES, PAGES, START_PAGE, VISITOR_PAGES } from './roles.js';

// As React Router (decodePath): an encoded "/" stays inside its part.
const decode = (pathname) => {
  try {
    return pathname
      .split('/')
      .map((part) => decodeURIComponent(part).replaceAll('/', '%2F'))
      .join('/');
  } catch {
    return pathname;
  }
};

const isUnder = (path, page) => new RegExp(`^${page}/`, 'i').test(path);

export function closestPage(pathname, role) {
  const pages = role ? NAV_PAGES[role] ?? [] : VISITOR_PAGES;
  const path = decode(pathname);
  const under = pages
    .filter(({ path: page }) => page !== PAGES.hut.path && isUnder(path, page))
    .sort((a, b) => b.path.length - a.path.length);
  if (under.length > 0) return under[0];
  return (role && START_PAGE[role]) || PAGES.hut;
}

// The link "or go to The hut" is left out when the button already goes there.
export const showsHutLink = (page) => page.path !== PAGES.hut.path;
