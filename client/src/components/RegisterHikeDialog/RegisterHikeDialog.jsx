/**
 * "Register a hike" (story MH-20, mockup docs/mockups/register-a-hike, screens 3-9 and the phone sheet).
 * A dialog on desktop, a sheet from the bottom on a phone. Three steps (Start from a popular hike, When, Route
 * description) and "Your route" with the passage points and the destination. Review hike validates the draft.
 * `form` is what hooks/useRegisterHike returns.
 */
import { useEffect, useRef } from 'react';
import { NOT_SAVED, POPULAR_HIKES, ROUTE_MAX } from '../../lib/hikes.js';
import { Button } from '../Button/Button.jsx';
import { DateTimeField } from '../DateTimeField/DateTimeField.jsx';
import { HikeOption } from '../HikeOption/HikeOption.jsx';
import { Modal } from '../Modal/Modal.jsx';
import { RouteEditor } from '../RouteEditor/RouteEditor.jsx';
import { StepHeading } from '../StepHeading/StepHeading.jsx';
import { TextArea } from '../TextArea/TextArea.jsx';
import styles from './RegisterHikeDialog.module.css';

export function RegisterHikeDialog({ form, onClose }) {
  const { values, errors, stepsDone, refusals } = form;
  const body = useRef(null);

  // Bring the first invalid field into view when validation fails or the hiker comes back to correct it.
  useEffect(() => {
    if (refusals === 0) return;
    body.current?.querySelector('[aria-invalid="true"]')?.focus();
  }, [refusals]);

  return (
    <Modal
      open
      className={styles.dialog}
      titleId="register-hike-title"
      focusTitle
      title="Register a hike"
      subtitle="Tell the hut where you are going and when you plan to be back. You can review your hike before registering."
      onCancel={onClose}
      onSubmit={form.review}
      extra={<p className={styles.footer}>{refusals ? NOT_SAVED : 'Nothing is saved yet.'}</p>}
      actions={
        <>
          <Button variant="outline" size="small" onClick={onClose}>
            Close
          </Button>
          <Button type="submit">Review hike</Button>
        </>
      }
    >
      <div ref={body} className={styles.body}>
        <div className={styles.columns}>
          <div className={styles.steps}>
            <section className={styles.step}>
              <StepHeading
                id="hike-step-popular"
                number={1}
                done={stepsDone.popular}
                title={
                  <>
                    Start from a popular hike <span className={styles.optional}>Optional</span>
                  </>
                }
              />
              <div className={styles.popular} role="radiogroup" aria-labelledby="hike-step-popular">
                {POPULAR_HIKES.map((hike) => (
                  <HikeOption key={hike.id} hike={hike} selected={form.popularId === hike.id} onSelect={() => form.choosePopular(hike)} />
                ))}
              </div>
            </section>

            <section className={styles.step}>
              <StepHeading id="hike-step-when" number={2} title="When" done={stepsDone.when} />
              <DateTimeField
                label="Departure"
                required
                day={values.departureDay}
                time={values.departureTime}
                onDayChange={(day) => form.set('departureDay', day)}
                onTimeChange={(time) => form.set('departureTime', time)}
                error={errors.departure}
              />
              <DateTimeField
                label="Expected return"
                required
                day={values.returnDay}
                time={values.returnTime}
                onDayChange={(day) => form.set('returnDay', day)}
                onTimeChange={(time) => form.set('returnTime', time)}
                error={errors.return}
              />
            </section>

            <section className={styles.step}>
              <StepHeading id="hike-step-route" number={3} title="Route description" done={stepsDone.route} />
              <TextArea
                label="Route"
                required
                placeholder="Describe the route, e.g. via the Chiaretto lake"
                maxLength={ROUTE_MAX}
                value={values.route}
                error={errors.route}
                onChange={(event) => form.set('route', event.target.value)}
              />
            </section>
          </div>

          <div className={styles.side}>
            <RouteEditor
              points={form.points}
              destination={values.destination}
              destinationError={errors.destination}
              canAdd={form.canAddPoint}
              route={form.route}
              onDestinationChange={(text) => form.set('destination', text)}
              onPointChange={form.changePoint}
              onRemove={form.removePoint}
              onAdd={form.addPoint}
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}
