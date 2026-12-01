/**
 * "Dietary needs and allergies" in Check your booking (story MH-05, mockup screens 1-4 and P1):
 * the lines, folded, and "+ Add a guest's needs" with the guests counted. The line being added or
 * edited is shown in a popup over the dialog (components/GuestNeedsDialog), rendered by the dialog.
 * `needs` is what hooks/useDietaryNeeds returns; `disabled` while the booking is being sent;
 * Each folded line shows its chips and, under them, its other requests (#151), so all of it can be read without Edit.
 * `labelledBy` is the id of a heading the page draws itself (New reservation: the numbered step 5, #155): then the
 * section has no title of its own.
 */
import removeIcon from '../../assets/dietary/remove.svg';
import { guests, lineChips } from '../../lib/dietaryNeeds.js';
import { Button } from '../Button/Button.jsx';
import { NeedChip } from '../NeedChip/NeedChip.jsx';
import styles from './DietaryNeeds.module.css';

// "2 of 4 guests". More guests than the party are said by the red alert on top of the dialog (#152), where it is
// seen without scrolling: the counter only counts.
function Counter({ counted, partySize, tooMany }) {
  const status = !tooMany && counted === partySize ? ' · every guest is counted' : null;
  return (
    <p className={styles.counter} aria-live="polite">
      {counted} of {partySize}
      <span className={styles.wide}> guests</span>
      {status}
    </p>
  );
}

function FoldedLine({ line, number, invalid, disabled, onOpen, onRemove }) {
  const chips = lineChips(line);
  const request = line.otherRequests.trim();
  return (
    <div className={`${styles.row} ${invalid ? styles.rowInvalid : ''}`}>
      <span className={styles.rowGuests}>{guests(line.guests)}</span>
      <span className={styles.lineNeeds}>
        {chips.length > 0 && (
          <span className={styles.chips}>
            {chips.map((chip, i) => <NeedChip key={i} kind={chip.kind} name={chip.name} />)}
          </span>
        )}
        {request && <span className={styles.request}>Other requests: {request}</span>}
        {chips.length === 0 && !request && <span className={styles.nothing}>Nothing chosen yet</span>}
      </span>
      <Button variant="ghost" size="small" disabled={disabled} aria-label={`Edit line ${number}`} onClick={onOpen}>
        Edit
      </Button>
      <button type="button" className={styles.remove} aria-label={`Remove line ${number}`} disabled={disabled} onClick={onRemove}>
        <img src={removeIcon} width="20" height="20" alt="" />
      </button>
    </div>
  );
}

export function DietaryNeeds({ needs, partySize, disabled, labelledBy }) {
  const { lines, counted, tooMany, errors } = needs;
  const free = Math.max(partySize - counted, 0);

  const add = (
    <div className={styles.add}>
      <Button variant="ghost" size="small" className={styles.addButton} disabled={disabled || free === 0} onClick={needs.add}>
        +&nbsp;&nbsp;Add a guest&apos;s needs
      </Button>
      <Counter counted={counted} partySize={partySize} tooMany={tooMany} />
    </div>
  );

  return (
    <section className={styles.needs} aria-labelledby={labelledBy ?? 'needs-title'}>
      {!labelledBy && (
        <div className={styles.head}>
          <h3 id="needs-title" className={styles.title}>Dietary needs and allergies</h3>
          <span className={styles.optional}>Optional</span>
        </div>
      )}
      <p className={styles.help}>
        <span className={styles.wide}>
          Add the needs of the guests who have any. Guests with exactly the same needs share one line:
          set how many they are. Choosing an allergy tells the kitchen to take special care.
        </span>
        <span className={styles.narrow}>
          Guests with the same needs share one line. An allergy tells the kitchen to take special care.
        </span>
      </p>

      {lines.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.emptyText}>No dietary needs or allergies for this booking.</p>
          {add}
        </div>
      ) : (
        <>
          <ul className={styles.lines}>
            {lines.map((line, i) => (
              <li key={line.key}>
                <FoldedLine
                  line={line}
                  number={i + 1}
                  invalid={Boolean(errors[line.key])}
                  disabled={disabled}
                  onOpen={() => needs.open(line.key)}
                  onRemove={() => needs.remove(line.key)}
                />
              </li>
            ))}
          </ul>
          {add}
        </>
      )}
    </section>
  );
}
