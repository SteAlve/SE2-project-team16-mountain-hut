/**
 * The colours of the occupancy (MH-12, Figma "Occupancy legend"), under the day title of Slots & tables.
 */
import styles from './OccupancyLegend.module.css';

const ENTRIES = [
  ['free', 'All free'],
  ['partial', 'Partly booked'],
  ['full', 'Full'],
];

export function OccupancyLegend() {
  return (
    <ul className={styles.legend} aria-label="Colours of the occupancy">
      {ENTRIES.map(([state, label]) => (
        <li key={state} className={styles.entry}>
          <span className={`${styles.swatch} ${styles[state]}`} aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  );
}
