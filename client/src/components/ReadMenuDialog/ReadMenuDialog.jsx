/**
 * "Menu" for hikers and visitors (mockup docs/mockups/meal-details, screen 2, phone 2): the whole menu
 * of a time, formatted as the staff wrote it, with the day, the time and the seats under the title.
 *   Choose this time (`onChoose`) is there only when the party can book it; Close (`onClose`) chooses nothing.
 * `slot` is the time, or null while the dialog is closed; `menu` is { status, menu } (hooks/useSlotMenus.js).
 * Always mounted, so closing gives the focus back to the Show menu that opened it.
 */
import { formatDay, formatTimeRange } from '../../lib/bookingDates.js';
import { menuStatusText } from '../../lib/menuStatus.js';
import { Button } from '../Button/Button.jsx';
import { MenuText } from '../MenuText/MenuText.jsx';
import { Modal } from '../Modal/Modal.jsx';
import styles from './ReadMenuDialog.module.css';

const slotLabel = ({ date, startsAt, endsAt, label }) =>
  `${formatDay(date)} · ${formatTimeRange(startsAt, endsAt)} · ${label}`;

export function ReadMenuDialog({ slot, menu, onChoose, onClose }) {
  const canChoose = Boolean(slot?.bookable);
  return (
    <Modal
      open={Boolean(slot)}
      title="Menu"
      subtitle={slot && slotLabel(slot)}
      titleId="read-menu-title"
      onCancel={onClose}
      onSubmit={canChoose ? onChoose : onClose}
      actions={
        <>
          <Button variant="outline" size="small" onClick={onClose}>
            Close
          </Button>
          {canChoose && (
            <Button type="submit" size="small">
              Choose this time
            </Button>
          )}
        </>
      }
    >
      {slot && (
        // With the keyboard: the focus on the box lets the arrows scroll it.
        <div className={styles.box} tabIndex={0} role="group" aria-label="The whole menu">
          {menu.status === 'set' ? <MenuText menu={menu.menu} /> : menuStatusText(menu.status, canChoose)}
        </div>
      )}
    </Modal>
  );
}
