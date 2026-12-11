/**
 * A slot of the day on the staff page (Figma "Slot row"): its time, its table set with the tables,
 * and its seats. A slot without tables is dashed, has 0 seats in red and the Choose tables
 * button (`onChooseTables`). `slot` is a StaffSlot of docs/openapi.json.
 * The occupancy (MH-12, Figma "Slot row with occupancy"): a slot with tables shows its booked seats
 * out of its seats and the free ones, and each table its own, coloured by OccupancyChips.
 * Under it, the menu of the slot (MH-10, Figma "Slot with menu"): see SlotMenu. `menuLocked`: the slot
 * has started, its menu stays as it is.
 */
import { formatTimeRange } from '../../lib/bookingDates.js';
import { bookedLabel, bookedOf, freeLabel, occupancyState } from '../../lib/occupancy.js';
import { durationLabel } from '../../lib/tableSets.js';
import { Button } from '../Button/Button.jsx';
import { OccupancyChips } from '../OccupancyChips/OccupancyChips.jsx';
import { SlotMenu } from '../SlotMenu/SlotMenu.jsx';
import styles from './SlotRow.module.css';

export function SlotRow({ slot, menuLocked, onChooseTables, onShowMenu, onWriteMenu }) {
  const { startsAt, endsAt, tableSet, totalSeats, bookedSeats, freeSeats } = slot;
  const range = formatTimeRange(startsAt, endsAt);

  return (
    <li className={`${styles.card} ${tableSet ? '' : styles.noTables}`}>
      <div className={styles.row}>
        <div className={styles.when}>
          <span className={styles.time}>{range}</span>
          <span className={styles.duration}>{durationLabel(startsAt, endsAt)}</span>
        </div>

        <div className={styles.tables}>
          {tableSet ? (
            <>
              <span className={styles.setName}>{tableSet.name}</span>
              <OccupancyChips tables={tableSet.tables} />
            </>
          ) : (
            <>
              <span className={styles.missing}>No tables yet</span>
              <span className={styles.note}>0 seats: hikers cannot book this time.</span>
            </>
          )}
        </div>

        {!tableSet && (
          <Button variant="outline" size="small" className={styles.choose} onClick={onChooseTables}>
            Choose tables
          </Button>
        )}

        {tableSet ? (
          <div className={`${styles.occupancy} ${styles[occupancyState(bookedSeats, totalSeats)]}`}>
            <span className={styles.booked} aria-hidden="true">{bookedOf(bookedSeats, totalSeats)}</span>
            <span className={styles.freeLabel} aria-hidden="true">{freeLabel(freeSeats)}</span>
            <span className={styles.hidden}>
              {bookedLabel(bookedSeats, totalSeats)}, {freeLabel(freeSeats)}
            </span>
          </div>
        ) : (
          <div className={styles.seats}>
            <span className={styles.total}>{totalSeats}</span>
            <span className={styles.unit}>seats</span>
          </div>
        )}
      </div>

      <SlotMenu menu={slot.menu} locked={menuLocked} onShow={onShowMenu} onWrite={onWriteMenu} />
    </li>
  );
}
