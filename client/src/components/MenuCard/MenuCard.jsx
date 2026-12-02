/**
 * The menu of the chosen time (Figma "Menu card", MH-10): in the summary of the booking page and, on a
 * phone, under the times. The area of a menu keeps its height: a long one scrolls inside it.
 * `menu` is { status, menu } (hooks/useSlotMenus.js); `bookable` is true when the time can be booked.
 */
import { MenuText } from '../MenuText/MenuText.jsx';
import { menuStatusText } from '../../lib/menuStatus.js';
import styles from './MenuCard.module.css';

export function MenuCard({ menu: { status, menu }, bookable, className = '' }) {
  return (
    <section className={`${styles.card} ${className}`} aria-label="Menu of the chosen time">
      <h3 className={styles.title}>Menu</h3>
      {status === 'set' ? (
        // With the keyboard: the focus on the area lets the arrows scroll it.
        <div key={menu} className={styles.area} tabIndex={0} role="group" aria-label="Menu">
          <MenuText menu={menu} />
        </div>
      ) : (
        <p className={styles.other}>{menuStatusText(status, bookable)}</p>
      )}
    </section>
  );
}
