import { dayParts } from '../../lib/bookingDates.js';
import { formatMoment } from '../../lib/changeBooking.js';
import { canEditParty } from '../../lib/hikeParty.js';
import { Button } from '../Button/Button.jsx';
import { HikePartySize, PartyMembersDisclosure } from '../HikeParty/HikeParty.jsx';
import { PlannedRoute } from '../PlannedRoute/PlannedRoute.jsx';
import styles from './HikeCard.module.css';

export function HikeCard({ hike, contact, hutTime, open = false, partyExpanded, onPartyExpandedChange, onEdit, onFinish, onCancel }) {
  const { weekday, day, month } = dayParts(hike.departureAt.slice(0, 10));

  return (
    <li className={styles.card} aria-label={`Hike to ${hike.destination}`}>
      <div className={styles.day} aria-hidden="true">
        <span className={styles.weekday}>{weekday}</span>
        <span className={styles.number}>{day}</span>
        <span className={styles.month}>{month}</span>
      </div>

      <div className={styles.details}>
        <div className={styles.heading}>
          <span className={`${styles.status} ${styles[hike.status.toLowerCase()]}`}>{hike.status === 'IN_PROGRESS' ? 'In progress' : hike.status.toLowerCase()}</span>
          <h3 className={`${styles.destination} ${hike.status === 'CANCELLED' ? styles.cancelled : ''}`}>{hike.destination}</h3>
        </div>
        <HikePartySize party={hike} />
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
      <div className={styles.party}>
        <PartyMembersDisclosure party={hike} contact={contact} expanded={partyExpanded} onExpandedChange={onPartyExpandedChange} you />
      </div>
      {hike.status === 'PLANNED' && (
        <footer className={styles.footer}>
          <span>Not leaving? Cancel the hike.</span>
          <div className={styles.actions}>
            {canEditParty(hike, hutTime) && <Button variant="outline" size="small" onClick={() => onEdit(hike)}>Edit</Button>}
            <Button variant="danger" size="small" onClick={() => onCancel(hike)}>Cancel hike</Button>
          </div>
        </footer>
      )}
      {hike.status === 'IN_PROGRESS' && (
        <footer className={styles.footer}>
          <span>Back, or never left? End the hike.</span>
          <Button size="small" onClick={() => onFinish(hike)}>End hike</Button>
        </footer>
      )}
      {hike.status === 'COMPLETED' && <footer className={styles.footer}>Completed on {formatMoment(hike.finishedAt)}.</footer>}
      {hike.status === 'CANCELLED' && <footer className={styles.footer}>Cancelled on {formatMoment(hike.finishedAt)}.</footer>}
    </li>
  );
}
