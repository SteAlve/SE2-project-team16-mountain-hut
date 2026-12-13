/**
 * The tables of a slot with their booked seats (MH-12, Figma "Table chip with occupancy"):
 * `T5 · 3/4` is table 5, with 3 of its 4 seats booked. Green when no seat is booked, yellow when
 * some are, red when none is free; the numbers say the same, so the colour is never the only sign.
 * `tables` is [{ tableNumber, capacity, bookedSeats }] (StaffSlotTable of docs/openapi.json).
 */
import { bookedLabel, bookedOf, occupancyState } from '../../lib/occupancy.js';
import styles from './OccupancyChips.module.css';

export function OccupancyChips({ tables }) {
  return (
    <ul className={styles.chips} aria-label="Tables">
      {[...tables]
        .sort((a, b) => a.tableNumber - b.tableNumber)
        .map(({ tableNumber, capacity, bookedSeats }) => (
          <li key={tableNumber} className={`${styles.chip} ${styles[occupancyState(bookedSeats, capacity)]}`}>
            <span className={styles.number}>T{tableNumber}</span>
            <span className={styles.seats} aria-hidden="true">
              · {bookedOf(bookedSeats, capacity)}
            </span>
            <span className={styles.hidden}>{bookedLabel(bookedSeats, capacity)}</span>
          </li>
        ))}
    </ul>
  );
}
