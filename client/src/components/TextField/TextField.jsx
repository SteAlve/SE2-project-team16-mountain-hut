/**
 * A labelled input with a helper text or, when `error` is set, an error message below it.
 * `revealable` adds the eye button that shows or hides a password (login, screens 1-4).
 * `search` adds the magnifier on the left (Figma "Search icon", Find the hiker of MH-07).
 * With `maxLength` the field takes no more characters, and a counter under it on the right shows the characters used
 * ("120 / 300"), as TextArea and the menu editor of MH-10. Set `showCount` to false to hide the counter.
 * Any other prop (name, type, value, onChange, autoComplete...) goes to the <input>.
 */
import { useId, useState } from 'react';
import eyeIcon from '../../assets/eye.svg';
import eyeOffIcon from '../../assets/eye-off.svg';
import styles from './TextField.module.css';

export function TextField({ label, required, helper, error, placeholder, revealable = false, search = false, showCount = true, ...inputProps }) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? helper;
  const [shown, setShown] = useState(false);
  const used = String(inputProps.value ?? '').length;
  const noteLine = note && (
    <p id={noteId} className={error ? styles.error : styles.helper}>
      {note}
    </p>
  );

  return (
    <div
      className={`${styles.field} ${error ? styles.invalid : ''} ${revealable ? styles.revealable : ''} ${search ? styles.search : ''}`}
    >
      <label htmlFor={id} className={styles.label}>
        {label}
        {required && (
          <span className={styles.required} aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      <div className={styles.control}>
        {search && (
          <svg className={styles.searchIcon} width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="8.5" cy="8.5" r="5.75" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="m13 13 4.25 4.25" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        )}
        <input
          id={id}
          className={styles.input}
          required={required}
          placeholder={error ? undefined : placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? noteId : undefined}
          {...inputProps}
          type={revealable && shown ? 'text' : inputProps.type}
        />
        {error && (
          <svg className={styles.icon} width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <rect x="9.1" y="5.2" width="1.8" height="6" rx="0.9" fill="currentColor" />
            <circle cx="10" cy="14.2" r="1.1" fill="currentColor" />
          </svg>
        )}
        {revealable && (
          <button
            type="button"
            className={styles.reveal}
            aria-label={shown ? 'Hide password' : 'Show password'}
            aria-controls={id}
            // Keep the focus in the field, so on a phone the keyboard stays open.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setShown((value) => !value)}
          >
            <img src={shown ? eyeOffIcon : eyeIcon} width="20" height="20" alt="" />
          </button>
        )}
      </div>
      {inputProps.maxLength && showCount ? (
        <div className={styles.footer}>
          {noteLine}
          <p className={styles.counter} aria-label={`${used} of ${inputProps.maxLength} characters`}>
            {used} / {inputProps.maxLength}
          </p>
        </div>
      ) : (
        noteLine
      )}
    </div>
  );
}
