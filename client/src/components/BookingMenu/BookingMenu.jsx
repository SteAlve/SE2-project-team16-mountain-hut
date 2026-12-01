/**
 * The menu of a time, closed (Figma "Booking menu", MH-10): its first words on one line and Show menu,
 * which opens the whole menu in place; Hide menu closes it. In the bar of Check availability and, with
 * `inCard`, at the bottom of a booking on My bookings (there the open menu is not cut).
 * `menu` is { status, menu } (hooks/useSlotMenus.js); `bookable` is true when the time can be booked;
 * `label` names it. Mount it with the slot as `key`, so another time starts closed.
 */
import { useId, useState } from 'react';
import { menuSummary } from '../../lib/menuText.js';
import { menuStatusText } from '../../lib/menuStatus.js';
import { Button } from '../Button/Button.jsx';
import { MenuText } from '../MenuText/MenuText.jsx';
import styles from './BookingMenu.module.css';

export function BookingMenu({ menu: { status, menu }, bookable = false, inCard = false, label = 'Menu of the chosen time' }) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const isSet = status === 'set';
  return (
    <section className={`${styles.menu} ${inCard ? styles.inCard : styles.inBar}`} aria-label={label}>
      <div className={styles.top}>
        <span className={styles.label}>Menu</span>
        {isSet && (
          <Button variant="ghost" size="small" className={styles.toggle} aria-expanded={isOpen} aria-controls={id} onClick={() => setIsOpen(!isOpen)}>
            {isOpen ? 'Hide menu' : 'Show menu'}
            <span className={styles.arrow} aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
          </Button>
        )}
      </div>
      <div id={id} className={`${styles.content} ${isOpen ? styles.open : ''}`}>
        {!isSet && <p className={styles.other}>{menuStatusText(status, bookable)}</p>}
        {isSet && !isOpen && <p className={styles.words}>{menuSummary(menu)}</p>}
        {isSet && isOpen && (
          <div className={styles.area} tabIndex={inCard ? undefined : 0} role="group" aria-label="Menu">
            <MenuText menu={menu} />
          </div>
        )}
      </div>
    </section>
  );
}
