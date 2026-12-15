/**
 * One hike of "Active hikes" (Figma "Active hike card", mockup docs/mockups/active-hikes, screens 1 and 3): the
 * expected return on the left (the time, and under it the day), then the hiker, the destination with the route, the
 * departure, planned route and read-only party disclosure.
 * `hike` is an item of GET /api/staff/hikes/active.
 */
import { useState } from 'react';
import { hikerName, returnParts } from '../../lib/activeHikes.js';
import { formatMoment } from '../../lib/changeBooking.js';
import { HikePartySize, PartyMembersDisclosure } from '../HikeParty/HikeParty.jsx';
import { PlannedRoute } from '../PlannedRoute/PlannedRoute.jsx';
import styles from './ActiveHikeCard.module.css';

const STATUS = {
  ON_TIME: { label: 'On time', icon: '✓' },
  LATE: { label: 'Late', icon: '◷' },
  OVERDUE: { label: 'Overdue', icon: '⚠︎' },
};

export function ActiveHikeCard({ hike }) {
  const [partyExpanded, setPartyExpanded] = useState(false);
  const back = returnParts(hike);
  const name = hikerName(hike);
  const status = STATUS[hike.state];
  const hoursLate = Math.min(6, Math.floor(hike.minutesLate / 60));
  const delayLabel = hoursLate > 0 ? `${hoursLate} h late` : status?.label;

  return (
    <li className={styles.card} data-state={hike.state} aria-label={`${name}, hike to ${hike.destination}`}>
      <div className={styles.return}>
        <span className={styles.label}>{delayLabel ?? 'Return'}</span>
        <span className={styles.time}>{back.time}</span>
        <span className={styles.day}>{back.day}</span>
      </div>

      <div className={styles.details}>
        <div className={styles.heading}>
          <h3 className={styles.hiker}>{name}</h3>
          {status && <span className={styles.badge}><span aria-hidden="true">{status.icon}</span>{status.label}</span>}
        </div>
        <HikePartySize party={hike} />
        <p className={styles.where}>
          <span className={styles.destination}>{hike.destination}</span>
          <span className={styles.route}>{hike.route}</span>
        </p>

        <dl className={styles.departure}>
          <dt>Departure</dt>
          <dd>{formatMoment(hike.departureAt)}</dd>
        </dl>

        <PlannedRoute hike={hike} />
        <PartyMembersDisclosure party={hike} contact={hike.hiker} expanded={partyExpanded} onExpandedChange={setPartyExpanded} />
      </div>
    </li>
  );
}
