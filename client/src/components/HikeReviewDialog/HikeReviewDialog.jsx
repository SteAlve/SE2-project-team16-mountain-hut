/** The shared review for registration, party editing and read-only departure or finish conflicts. */
import { useEffect, useId, useRef } from 'react';
import { formatMoment } from '../../lib/changeBooking.js';
import { HUT_NAME, NOT_SAVED, startOf } from '../../lib/hikes.js';
import { identifiedCount, isPartySizeKnown, MAX_PARTY_SIZE, PARTY_READ_ONLY, peopleLabel } from '../../lib/hikeParty.js';
import { Alert } from '../Alert/Alert.jsx';
import { Button } from '../Button/Button.jsx';
import { Modal } from '../Modal/Modal.jsx';
import { PeopleStepper } from '../PeopleStepper/PeopleStepper.jsx';
import { PartyEditor } from './PartyEditor.jsx';
import styles from './HikeReviewDialog.module.css';

function PartySizeSelector({ party, draft, readOnly }) {
  const labelId = useId();
  const known = isPartySizeKnown(party);
  return (
    <div className={styles.partySize}>
      <p id={labelId} className={styles.label}>Party size</p>
      {readOnly ? (
        <p className={styles.note}>{known ? peopleLabel(party.partySize) : 'Not specified'}</p>
      ) : (
        <>
          <div className={styles.modes} role="group" aria-labelledby={labelId}>
            <Button size="small" variant={known ? 'ghost' : 'primary'} aria-pressed={!known} onClick={() => draft.changeSize(null)}>
              Not specified
            </Button>
            <Button size="small" variant={known ? 'primary' : 'ghost'} aria-pressed={known} onClick={() => !known && draft.changeSize(identifiedCount(party))}>
              Specify number
            </Button>
          </div>
          {known && (
            <>
              <PeopleStepper value={party.partySize} min={identifiedCount(party)} max={MAX_PARTY_SIZE} onChange={draft.changeSize} labelledBy={labelId}
                maxMessage={`At most ${MAX_PARTY_SIZE} people.`} />
              <p className={styles.note}>You are already included in the total.</p>
            </>
          )}
        </>
      )}
    </div>
  );
}

function HikeReviewSummary({ hike, registering, party, draft, readOnly }) {
  const times = [
    ['Departure', formatMoment(hike.departureAt)],
    ['Expected return', formatMoment(hike.returnAt)],
    [registering ? 'Destination' : 'Hike destination', hike.destination],
  ];
  const route = [startOf(hike), ...hike.passagePoints, hike.destination];
  if (hike.start === null) route.push(`Return to ${HUT_NAME}`);

  return (
    <section className={styles.summary}>
      <h3 className={styles.heading}>Review hike</h3>
      <PartySizeSelector party={party} draft={draft} readOnly={readOnly} />
      <dl className={styles.times}>
        {times.map(([label, value]) => (
          <div key={label} className={styles.time}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className={styles.route}>
        <h4>Hike route</h4>
        <p className={styles.label}>Route description</p>
        <p className={styles.description}>{hike.route}</p>
        <p className={styles.label}>Planned route</p>
        <ol className={styles.stops} aria-label="Planned route">
          {route.map((stop, index) => <li key={index}>{stop}</li>)}
        </ol>
      </div>
    </section>
  );
}

export function HikeReviewDialog({ hike, contact, draft, registering = false, pending, error, onClose, onSave }) {
  const message = useRef(null);
  const errorMessage = error?.message;
  const readOnly = error?.kind === 'locked' || error?.kind === 'missing';
  const subtitle = readOnly
    ? (error.kind === 'locked' ? PARTY_READ_ONLY : undefined)
    : (registering ? undefined : 'Update the party information before your hike starts. Route and timing are read-only.');

  useEffect(() => {
    if (errorMessage) message.current?.focus();
  }, [errorMessage]);

  const close = () => {
    if (pending) return;
    if (registering && !draft.canLeaveEditor()) return;
    onClose();
  };

  // An edit with nothing changed has nothing to save (#295): no request and no "updated" note.
  const nothingToSave = !registering && !draft.hasChanges;

  const save = () => {
    if (!pending && !readOnly && !nothingToSave && draft.canLeaveEditor()) onSave(draft.party);
  };

  return (
    <Modal
      open wider focusTitle
      className={styles.dialog}
      actionsClassName={styles.actions}
      titleId="hike-review-title"
      title="Check your hike"
      subtitle={subtitle}
      isPending={pending}
      onCancel={close}
      onSubmit={save}
      extra={!readOnly && <p className={styles.footerNote}>{error ? NOT_SAVED : 'Nothing is saved yet.'}</p>}
      actions={readOnly ? <Button onClick={close}>Close</Button> : (
        <>
          <Button variant="outline" size="small" disabled={pending} onClick={close}>{registering ? 'Back' : 'Cancel'}</Button>
          <Button type="submit" disabled={pending || nothingToSave}>
            {registering ? (pending ? 'Registering…' : 'Register hike') : (pending ? 'Saving…' : 'Save changes')}
          </Button>
        </>
      )}
    >
      {error && <div tabIndex={-1} ref={message}><Alert>{error.message}</Alert></div>}
      {error?.kind !== 'missing' && (
        <fieldset className={styles.columns} disabled={pending} aria-busy={pending || undefined}>
          <HikeReviewSummary hike={hike} registering={registering} party={readOnly ? hike : draft.party} draft={draft} readOnly={readOnly} />
          <PartyEditor contact={contact} draft={draft} savedParty={readOnly ? hike : null} />
        </fieldset>
      )}
      <span className={styles.srOnly} role="status">{pending ? (registering ? 'Registering…' : 'Saving…') : ''}</span>
    </Modal>
  );
}
