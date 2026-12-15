/**
 * ACTIVE HIKES (story MH-21, mockup docs/mockups/active-hikes): the hikes in progress of all hikers, for the employee
 * and the warden, by expected return time, the soonest first. Read only: the only button is Refresh. The list also
 * refreshes by itself every 5 minutes; a failed refresh keeps the list and shows the red note above it.
 * Only the staff sees it: the route is wrapped in RequireRole. If the session ends meanwhile (401), the login follows.
 */
import { Navigate } from 'react-router-dom';
import { ActiveHikeCard } from '../../components/ActiveHikeCard/ActiveHikeCard.jsx';
import { Alert } from '../../components/Alert/Alert.jsx';
import { Button } from '../../components/Button/Button.jsx';
import { useActiveHikes } from '../../hooks/useActiveHikes.js';
import { activePartyCount, updatedLine } from '../../lib/activeHikes.js';
import { HUT_LABEL } from '../../lib/hikes.js';
import styles from '../MyHikesPage/MyHikesPage.module.css';
import own from './ActiveHikesPage.module.css';

const GOOD_TO_KNOW = [
  'A hike is on this list from its planned departure time until the hiker declares it finished.',
  'Hikes are listed by expected return time, the soonest first.',
  'A hike whose expected return time has passed stays on the list until it is finished.',
  'Green: on time. Yellow: late. Red: overdue, 2 hours or more late.',
  'A hike starts and ends at the hut. The destination is the point it reaches.',
  'The list refreshes every 5 minutes (:00, :05, :10…). Use Refresh to update it now.',
  'Party size and member details may not be provided for every hike.',
];

const LOGIN_STATE = { from: '/hikes/active', page: 'see the active hikes' };

export function ActiveHikesPage() {
  const list = useActiveHikes();

  if (list.loggedOut) return <Navigate to="/login" replace state={LOGIN_STATE} />;

  return (
    <div className={styles.screen}>
      <main className={styles.page}>
        <div className={styles.main}>
          <header className={styles.intro}>
            <div className={styles.heading}>
              <p className={styles.eyebrow}>{HUT_LABEL}</p>
              <h1 className={styles.title}>Active hikes</h1>
              <p className={styles.subtitle}>Hikes in progress, by expected return time.</p>
            </div>
            <div className={own.status}>
              {list.hikes?.length > 0 && <p className={own.count}>{activePartyCount(list.hikes)}</p>}
              <div className={own.refresh}>
                {list.updatedAt && <span className={own.updated}>{updatedLine(list.updatedAt)}</span>}
                <Button variant="outline" size="small" onClick={list.refresh} disabled={list.isRefreshing}>
                  Refresh
                </Button>
              </div>
            </div>
          </header>

          {list.alert && <Alert>{list.alert}</Alert>}

          {list.isLoading && <p className={styles.hint}>Loading the active hikes…</p>}

          {list.hikes?.length === 0 && (
            <section className={styles.empty}>
              <h2 className={styles.emptyTitle}>No active hikes.</h2>
              <p className={styles.hint}>
                Hikers who are on a hike will appear here, with the time they expect to be back.
              </p>
            </section>
          )}

          {list.hikes?.length > 0 && (
            <ul className={styles.list} aria-label="Active hikes">
              {list.hikes.map((hike) => <ActiveHikeCard key={hike.id} hike={hike} />)}
            </ul>
          )}
        </div>

        <aside className={styles.know} aria-labelledby="good-to-know">
          <h2 id="good-to-know" className={styles.knowTitle}>Good to know</h2>
          <ul className={styles.knowList}>
            {GOOD_TO_KNOW.map((text) => (
              <li key={text} className={styles.knowItem}>
                <span className={styles.blaze} aria-hidden="true" />
                {text}
              </li>
            ))}
          </ul>
        </aside>
      </main>
    </div>
  );
}
