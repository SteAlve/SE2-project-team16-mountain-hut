/**
 * One hike of "My hikes" (Figma "Hike card", mockup docs/mockups/register-a-hike, screens 1 and 8): the day of the
 * departure, the destination, the route, the departure and the return, and the planned route (PlannedRoute).
 * `open` opens the passage points at first: the hike just registered is shown with its points open (screen 8).
 * A hike has no buttons: completing it (MH-22) and updating it (MH-27) are other stories.
 * `hike` is an item of GET /api/hikes.
 */
import { dayParts } from '../../lib/bookingDates.js';
import { formatMoment } from '../../lib/changeBooking.js';
import { PlannedRoute } from '../PlannedRoute/PlannedRoute.jsx';
import styles from './HikeCard.module.css';

export function HikeCard({ hike, open = false }) {
  const { weekday, day, month } = dayParts(hike.departureAt.slice(0, 10));

  return (
    <li className={styles.card} aria-label={`Hike to ${hike.destination}`}>
      <div className={styles.day} aria-hidden="true">
        <span className={styles.weekday}>{weekday}</span>
        <span className={styles.number}>{day}</span>
        <span className={styles.month}>{month}</span>
      </div>

      <div className={styles.details}>
        <h3 className={styles.destination}>{hike.destination}</h3>
        <p className={styles.route}>{hike.route}</p>

        <dl className={styles.times}>
          <div className={styles.time}>
            <dt>Departure</dt>
            <dd>{formatMoment(hike.departureAt)}</dd>
          </div>
          <div className={styles.time}>
            <dt>Return</dt>
            <dd>{formatMoment(hike.returnAt)}</dd>
          </div>
        </dl>

        <PlannedRoute hike={hike} open={open} />
      </div>
    </li>
  );
}
