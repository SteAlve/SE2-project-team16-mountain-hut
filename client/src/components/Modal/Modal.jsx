/**
 * The frame of the dialogs of the staff page: a dialog on desktop, a sheet from the bottom on a
 * phone, where the content scrolls and the buttons stay at the bottom, the main one first.
 * It is a <form>: the main button of `actions` is `type="submit"` and calls `onSubmit`.
 * Esc calls `onCancel`, unless `isPending`: then the dialog cannot be closed at all. The content
 * stays mounted while closed, so a dialog hidden under another one (e.g. Add a slot under New
 * table set) keeps what was typed.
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
  // The latest props, for the `close` event, which fires after the render that closed the dialog.
  const latest = useRef({ open, isPending, onCancel });
  useLayoutEffect(() => { latest.current = { open, isPending, onCancel }; });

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

  useEffect(() => {
    if (!open || !isPending) return undefined;
    // Chromium honours preventDefault() on `cancel` once per user activation, so a second Esc with
    // no click in between would close the dialog. Stopping the key never asks it to close. On the
    // document, because the pressed button is now disabled and the focus may have left the dialog.
    const stopEscape = (event) => { if (event.key === 'Escape') event.preventDefault(); };
    document.addEventListener('keydown', stopEscape, true);
    return () => document.removeEventListener('keydown', stopEscape, true);
  }, [open, isPending]);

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
      onClose={(event) => {
        // The browser closed the dialog on its own (e.g. a close request with no `cancel` event):
        // reopen it while the request is pending, otherwise tell the page it was cancelled. Not
        // when the page closed it, removed it, or opened it again (StrictMode runs effects twice),
        // nor for a <dialog> inside it (the time picker), whose `close` React passes on to here.
        const dialog = event.currentTarget;
        const { open: wanted, isPending: pending, onCancel: cancel } = latest.current;
        if (event.target !== dialog || !wanted || !dialog.isConnected || dialog.open) return;
        if (pending) dialog.showModal();
        else cancel();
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
