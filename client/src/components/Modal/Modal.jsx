/**
 * The frame of the dialogs of the staff page: a dialog on desktop, a sheet from the bottom on a
 * phone, where the content scrolls and the buttons stay at the bottom, the main one first.
 * It is a <form>: the main button of `actions` is `type="submit"` and calls `onSubmit`.
 * Esc calls `onCancel`, unless `isPending`. The content stays mounted while closed, so a dialog
 * hidden under another one (e.g. Add a slot under New table set) keeps what was typed.
 * `extra` is the secondary action on the left of the buttons (e.g. "+ New table set").
 * `wide` is for New table set; `wider` for Change your booking (MH-06), which has two columns of choices.
 * `className` sets another width (e.g. Start from a previous menu, MH-10, and Register a hike, MH-20, which have two columns).
 * `actionsClassName` customizes the footer layout. `focusTitle` starts keyboard focus at the heading.
 * `mark` is drawn above the title (e.g. the trail blaze of a saved reservation).
 */
import { useEffect, useLayoutEffect, useRef } from 'react';
import styles from './Modal.module.css';

export function Modal({ open, title, subtitle, titleId, wide = false, mark, wider = false, centeredOnPhone = false, className = '', actionsClassName = '', focusTitle = false, isPending, onCancel, onSubmit, actions, extra, children }) {
  const ref = useRef(null);
  const heading = useRef(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    // Close before removing the focused dialog so the browser can restore its opener.
    return () => { if (focusTitle && dialog.open) dialog.close(); };
  }, [focusTitle]);

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) {
      dialog.showModal();
      if (focusTitle) heading.current.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open, focusTitle]);

  return (
    <dialog
      ref={ref}
      data-centered={centeredOnPhone || undefined}
      className={`${styles.dialog} ${wide ? styles.wide : ''} ${wider ? styles.wider : ''} ${className}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!isPending) onCancel();
      }}
    >
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!isPending) onSubmit();
        }}
      >
        <div className={styles.content}>
          <span className={styles.handle} aria-hidden="true" />
          <header className={styles.header}>
            {mark}
            <h2 ref={heading} id={titleId} className={styles.title} tabIndex={focusTitle ? -1 : undefined}>{title}</h2>
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          </header>
          {children}
        </div>
        <div className={`${styles.actions} ${actionsClassName}`}>
          {extra && <div className={styles.extra}>{extra}</div>}
          {actions}
        </div>
      </form>
    </dialog>
  );
}
