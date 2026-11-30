/**
 * The people stepper (Figma "People stepper"): − value +, from `min` to `max`.
 * The value can also be typed (#150): a field that takes only digits, as a spin button (the arrow keys add and take
 * away one, as − and +). A number from `min` to `max` counts at once; while the field is empty or out of range it
 * is marked and nothing changes. Leaving the field (or Enter, which never sends the form around it) puts back the
 * last good number, or `max` for a number above it.
 */
import { useState } from 'react';
import styles from './PeopleStepper.module.css';

export function PeopleStepper({ value, min = 1, max, onChange, labelledBy }) {
  // What is being typed, or null while the field shows `value`.
  const [draft, setDraft] = useState(null);
  const shown = draft ?? String(value);
  const typed = Number(shown);
  const invalid = draft !== null && (draft === '' || typed < min || typed > max);

  const step = (n) => {
    setDraft(null);
    onChange(n);
  };

  const type = (text) => {
    const digits = text.replace(/\D/g, '');
    setDraft(digits);
    const n = Number(digits);
    if (digits !== '' && n >= min && n <= max && n !== value) onChange(n);
  };

  const commit = () => {
    if (draft !== null && draft !== '' && typed > max) onChange(max);
    setDraft(null);
  };

  const onKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commit();
    } else if (event.key === 'ArrowUp' && value < max) {
      event.preventDefault();
      step(value + 1);
    } else if (event.key === 'ArrowDown' && value > min) {
      event.preventDefault();
      step(value - 1);
    }
  };

  return (
    <div className={styles.stepper} role="group" aria-labelledby={labelledBy}>
      <button
        type="button"
        className={styles.step}
        aria-label="One fewer"
        disabled={value <= min}
        onClick={() => step(value - 1)}
      >
        −
      </button>
      <input
        className={`${styles.value} ${invalid ? styles.invalid : ''}`}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        role="spinbutton"
        aria-labelledby={labelledBy}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={Number.isSafeInteger(max) && max < Number.MAX_SAFE_INTEGER ? max : undefined}
        aria-invalid={invalid || undefined}
        maxLength={String(max).length}
        style={{ width: `${Math.max(shown.length, 1) + 2}ch` }}
        value={shown}
        onChange={(event) => type(event.target.value)}
        onBlur={commit}
        onKeyDown={onKeyDown}
        onFocus={(event) => event.target.select()}
      />
      <button
        type="button"
        className={styles.step}
        aria-label="One more"
        disabled={value >= max}
        onClick={() => step(value + 1)}
      >
        +
      </button>
    </div>
  );
}
