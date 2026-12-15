/**
 * PAGE NOT FOUND: what any address that is not a page of the app shows (issue #284,
 * docs/mockups/page-not-found). It stays at the address that was typed, under the navbar of the
 * role, and says which address it was. The button goes to the closest page (lib/pageNotFound.js);
 * "or go to The hut" is under it when the button goes elsewhere.
 * The server answers these addresses with 404 too (server/src/clientPages.js).
 */
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { closestPage, showsHutLink } from '../../lib/pageNotFound.js';
import { PAGES } from '../../lib/roles.js';
import { NotFoundIllustration } from './NotFoundIllustration.jsx';
import styles from './NotFoundPage.module.css';

export function NotFoundPage() {
  const { user, isLoading } = useAuth();
  const { pathname, search } = useLocation();

  // Until the server says who is logged in, the button could point to the wrong page.
  if (isLoading) return null;

  const page = closestPage(pathname, user?.role);

  return (
    <main className={styles.page}>
      <NotFoundIllustration className={styles.illustration} />
      <h1 className={styles.title}>Page not found</h1>
      <p className={styles.text}>
        There is no page at <code className={styles.address}>{`${pathname}${search}`}</code>.{' '}
        <span className={styles.line}>The link may be mistyped or out of date.</span>
      </p>
      <Link to={page.path} className={styles.button}>
        Go to {page.label}
      </Link>
      {showsHutLink(page) && (
        <p className={styles.more}>
          or go to <Link to={PAGES.hut.path}>{PAGES.hut.label}</Link>
        </p>
      )}
    </main>
  );
}
