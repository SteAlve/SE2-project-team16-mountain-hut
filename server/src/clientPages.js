/**
 * CLIENT PAGES: the addresses the router of the client has a page for (client/src/App.jsx).
 * In Docker the server sends index.html for every address that is not under /api, so the client can
 * draw it; for any other address the client draws "Page not found" (issue #284), and the server
 * answers 404 instead of 200, so a wrong link is a 404 for the browser, monitoring and search engines.
 * A test of the client checks that this list and the router have the same pages.
 */
export const CLIENT_PAGES = Object.freeze([
  '/',
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/change-password',
  '/book',
  '/bookings',
  '/hikes',
  '/slots',
  '/reservations/new',
  '/hikes/active',
]);

// As the router of the client: case does not count, nor a "/" at the end.
const normalise = (path) => path.toLowerCase().replace(/\/+$/, '') || '/';

const pages = new Set(CLIENT_PAGES);

export const isClientPage = (path) => pages.has(normalise(path));
