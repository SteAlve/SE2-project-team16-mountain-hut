/**
 * A time of the chosen day with the first words of its menu (Figma "Time slot with menu", MH-11).
 * The whole card chooses the time. Show menu (`onShowMenu`) is there only when the first words are cut
 * after three lines, which depends on the width of the card; it works on a time that cannot be chosen
 * too. `menu` is { status, menu } (hooks/useSlotMenus.js); the other props are those of TimeSlot.
 */
import { useId, useLayoutEffect, useRef, useState } from 'react';
import checkIcon from '../../assets/booking/slot-check.svg';
import { menuSummary } from '../../lib/menuText.js';
import { TimeSlotText } from '../TimeSlot/TimeSlot.jsx';
import slotStyles from '../TimeSlot/TimeSlot.module.css';
import styles from './TimeSlotWithMenu.module.css';

const OTHER_TEXT = {
  loading: 'Loading the menu…',
  empty: 'No menu yet',
  failed: 'The menu could not be loaded.',
};

function FirstWords({ id, menu, describedBy, onShowMenu }) {
  const text = menuSummary(menu);
  const ref = useRef(null);
  const [isCut, setIsCut] = useState(false);

  useLayoutEffect(() => {
    const words = ref.current;
    const measure = () => setIsCut(words.scrollHeight > words.clientHeight + 1);
    // Called at once too. The fonts can change where the lines break without changing the size.
    const observer = new ResizeObserver(measure);
    observer.observe(words);
    document.fonts.addEventListener('loadingdone', measure);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', measure);
    };
  }, [text]);

  return (
    <>
      <p ref={ref} id={id} className={styles.words}>{text}</p>
      {isCut && (
        <button type="button" className={styles.show} aria-haspopup="dialog" aria-describedby={describedBy} onClick={onShowMenu}>
          Show menu
        </button>
      )}
    </>
  );
}

export function TimeSlotWithMenu({ slot, menu, selected, onSelect, onShowMenu, allowUnavailable = false }) {
  const id = useId();
  const { bookable } = slot;
  const state = selected ? slotStyles.selected : bookable ? '' : `${slotStyles.disabled} ${styles.unavailable}`;
  const canChoose = bookable || allowUnavailable;
  return (
    <div
      className={`${slotStyles.slot} ${state} ${styles.card}`}
      role="group"
      aria-labelledby={`${id}time`}
    >
      <button
        type="button"
        role="radio"
        id={`${id}time`}
        aria-checked={selected}
        aria-describedby={`${id}menu`}
        disabled={!canChoose}
        className={styles.choose}
        onClick={onSelect}
      >
        <TimeSlotText slot={slot} />
      </button>
      <div className={styles.menu}>
        <span className={styles.label}>Menu</span>
        {menu.status === 'set' ? (
          <FirstWords id={`${id}menu`} menu={menu.menu} describedBy={`${id}time`} onShowMenu={onShowMenu} />
        ) : (
          <p id={`${id}menu`} className={styles.other}>{OTHER_TEXT[menu.status]}</p>
        )}
      </div>
      {selected && <img src={checkIcon} alt="" width="24" height="24" className={slotStyles.check} />}
    </div>
  );
}
