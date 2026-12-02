/**
 * One hike of "Active hikes" (Figma "Active hike card", mockup docs/mockups/active-hikes, screens 1 and 3): the
 * expected return on the left (the time, and under it the day), then the hiker, the destination with the route, the
 * departure and the planned route (PlannedRoute). Read only: the card has no buttons.
 * `hike` is an item of GET /api/staff/hikes/active.
 */
import { hikerName, returnParts } from '../../lib/activeHikes.js';
import { formatMoment } from '../../lib/changeBooking.js';
import { PlannedRoute } from '../PlannedRoute/PlannedRoute.jsx';
import styles from './ActiveHikeCard.module.css';

export function ActiveHikeCard({ hike }) {
  const back = returnParts(hike);
  const name = hikerName(hike);

  return (
    <li className={styles.card} aria-label={`${name}, hike to ${hike.destination}`}>
      <div className={styles.return}>
        <span className={styles.label}>Return</span>
        <span className={styles.time}>{back.time}</span>
        <span className={styles.day}>{back.day}</span>
      </div>

      <div className={styles.details}>
        <h3 className={styles.hiker}>{name}</h3>
        <p className={styles.where}>
          <span className={styles.destination}>{hike.destination}</span>
          <span className={styles.route}>{hike.route}</span>
        </p>

        <dl className={styles.departure}>
          <dt>Departure</dt>
          <dd>{formatMoment(hike.departureAt)}</dd>
        </dl>

        <PlannedRoute hike={hike} />
      </div>
    </li>
  );
}
