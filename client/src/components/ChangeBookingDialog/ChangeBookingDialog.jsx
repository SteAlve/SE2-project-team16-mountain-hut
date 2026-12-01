/**
 * "Change your booking" (story MH-06, mockup docs/mockups/hiker-booking-page, screens 3-9 and the phone sheet).
 * A dialog on desktop, a sheet from the bottom on a phone. The booking is filled in with the same three steps
 * as Book a table (Day, How many people, Time), "After the change" says what would be saved, and the dietary
 * needs are listed as in MH-05. Nothing is saved until Save changes; Close (or Esc) leaves the booking as it is.
 * Adding or editing a guest's needs opens a popup over this dialog with only that line (GuestNeedsDialog):
 * Done keeps the change, Cancel leaves the line as it was. While saving, every control is disabled.
 * `booking` is the saved booking; `change` is what hooks/useChangeBooking returns.
 */
import { formatDay, formatTimeRange } from '../../lib/bookingDates.js';
import { bookingNow, bookingReference } from '../../lib/changeBooking.js';
import { tooManyGuests } from '../../lib/dietaryNeeds.js';
import { Alert } from '../Alert/Alert.jsx';
import { Button } from '../Button/Button.jsx';
import { DayStrip } from '../DayStrip/DayStrip.jsx';
import { DietaryNeeds } from '../DietaryNeeds/DietaryNeeds.jsx';
import { GuestNeedsDialog } from '../GuestNeedsDialog/GuestNeedsDialog.jsx';
import { Modal } from '../Modal/Modal.jsx';
import { PeopleStepper } from '../PeopleStepper/PeopleStepper.jsx';
import { StepHeading } from '../StepHeading/StepHeading.jsx';
import { TimeSlot } from '../TimeSlot/TimeSlot.jsx';
import styles from './ChangeBookingDialog.module.css';

function footerText({ alert, needsOnly }) {
  if (alert) return 'Your booking has not changed.';
  return needsOnly ? 'Day, time and tables unchanged.' : 'Nothing is saved yet.';
}

export function ChangeBookingDialog({ booking, change, today, onClose, onSave }) {
  const { date, slot, partySize, needs, needsOnly, isPending, alert } = change;
  const seatsChange = 'slotId' in change.changes || 'partySize' in change.changes;
  // A smaller party than the guests of the dietary needs cannot be saved (#152): the alert is drawn where it is seen
  // without scrolling, beside the summary on a computer and under the party size on a phone.
  const tooMany = needs.tooMany && <Alert>{tooManyGuests(needs.counted, partySize)}</Alert>;

  return (
    <>
      <Modal
        open
        wider
        titleId="change-title"
        title={
          <>
            Change your booking <span className={styles.reference}>{bookingReference(booking.id)}</span>
          </>
        }
        subtitle={`Now: ${bookingNow(booking)}. Nothing changes until you save.`}
        isPending={isPending}
        onCancel={onClose}
        onSubmit={onSave}
        extra={<p className={styles.footer}>{footerText({ alert, needsOnly })}</p>}
        actions={
          <>
            <Button variant="outline" size="small" disabled={isPending} onClick={onClose}>
              Close
            </Button>
            <Button type="submit" size="small" disabled={!change.canSave}>
              {isPending ? 'Saving…' : 'Save changes'}
            </Button>
          </>
        }
      >
        <div className={styles.columns}>
          <div className={styles.steps}>
            <fieldset className={styles.group} disabled={isPending}>
              <section className={styles.step}>
                <StepHeading id="change-step-day" number={1} title="Day" done />
                <DayStrip
                  days={change.days}
                  selected={date}
                  today={today}
                  onSelect={change.chooseDate}
                  onReachEnd={change.showMoreDays}
                  labelledBy="change-step-day"
                />
              </section>

              <section className={styles.step}>
                <StepHeading id="change-step-people" number={2} title="How many people" done />
                <div className={styles.people}>
                  <PeopleStepper
                    value={partySize}
                    max={Number.MAX_SAFE_INTEGER}
                    onChange={change.setPartySize}
                    labelledBy="change-step-people"
                  />
                  <span className={styles.hint}>Including you.</span>
                </div>
                {tooMany && <div className={styles.onPhone}>{tooMany}</div>}
              </section>

              <section className={styles.step}>
                <StepHeading id="change-step-time" number={3} title="Time" done={Boolean(slot)} />
                {change.slots.length > 0 ? (
                  <div className={styles.slots} role="radiogroup" aria-labelledby="change-step-time">
                    {change.slots.map((s) => (
                      <TimeSlot key={s.slotId} slot={s} selected={slot?.slotId === s.slotId} onSelect={() => change.chooseSlot(s.slotId)} />
                    ))}
                  </div>
                ) : change.slotsFailed ? (
                  <div className={styles.retry}>
                    <p className={styles.hint}>The times could not be loaded. The dietary needs can still be saved.</p>
                    <Button variant="outline" size="small" onClick={change.retrySlots}>Try again</Button>
                  </div>
                ) : (
                  <p className={styles.hint}>{change.isLoading ? 'Loading the times…' : 'No times on this day.'}</p>
                )}
              </section>
            </fieldset>
          </div>

          <div className={styles.side}>
            {needsOnly ? (
              <Alert variant="info">
                Only the dietary needs changed. No availability check is needed and your tables stay the same.
              </Alert>
            ) : (
              <section className={styles.after} aria-labelledby="change-after-title">
                <h3 id="change-after-title" className={styles.afterTitle}>After the change</h3>
                <dl className={styles.rows}>
                  <div className={styles.row}>
                    <dt>Day</dt>
                    <dd>{formatDay(date)}</dd>
                  </div>
                  <div className={styles.row}>
                    <dt>Time</dt>
                    <dd className={styles.mono}>{slot ? formatTimeRange(slot.startsAt, slot.endsAt) : 'Choose a time'}</dd>
                  </div>
                  <div className={styles.row}>
                    <dt>People</dt>
                    <dd>{partySize === booking.partySize ? partySize : `${booking.partySize} → ${partySize}`}</dd>
                  </div>
                  <div className={styles.row}>
                    <dt>Tables</dt>
                    <dd className={styles.muted}>{seatsChange ? 'Chosen when you save' : 'Unchanged'}</dd>
                  </div>
                </dl>
              </section>
            )}

            {tooMany && <div className={styles.onDesktop}>{tooMany}</div>}

            {alert && <Alert>{alert}</Alert>}

            <DietaryNeeds needs={needs} partySize={partySize} disabled={isPending} />
          </div>
        </div>
      </Modal>
      {needs.openKey !== null && <GuestNeedsDialog needs={needs} partySize={partySize} disabled={isPending} />}
    </>
  );
}
