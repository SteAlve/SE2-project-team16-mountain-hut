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

// As the router of the client (React Router, decodePath): each part of the address is decoded, so
// /%68ikes is /hikes; an encoded "/" stays inside its part; an address with a wrong encoding is left
// as it is, so it is no page.
const decode = (path) => {
  try {
    return path
      .split('/')
      .map((part) => decodeURIComponent(part).replaceAll('/', '%2F'))
      .join('/');
  } catch {
    return path;
  }
};

// As the router of the client (React Router, compilePath): case does not count, nor "/" at the end.
const matchers = CLIENT_PAGES.map((page) => new RegExp(`^${page.replace(/\/$/, '')}/*$`, 'i'));

export const isClientPage = (path) => {
  const decoded = decode(path);
  return matchers.some((matcher) => matcher.test(decoded));
};
