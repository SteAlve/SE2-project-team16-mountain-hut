import { useId } from 'react';
import { Alert } from '../Alert/Alert.jsx';
import { Button } from '../Button/Button.jsx';
import { Modal } from '../Modal/Modal.jsx';
import { formatMoment } from '../../lib/changeBooking.js';
import styles from './FinishHikeDialog.module.css';

export function FinishHikeDialog({ hike, action, pending, error, onCancel, onFinish }) {
  const id = useId();
  const isCancel = action === 'cancel';
  const already = error?.kind === 'already';
  const missing = error?.kind === 'missing';
  const subtitle = isCancel
    ? `Your hike to ${hike.destination} (${formatMoment(hike.departureAt)}) will be cancelled. This cannot be undone.`
    : `Tell the hut how your hike to ${hike.destination} went. This cannot be undone.`;
  const finalStatus = error?.hike?.status === 'CANCELLED' ? 'cancelled' : 'completed';
  const finalTime = error?.hike?.finishedAt ? ` (${formatMoment(error.hike.finishedAt)})` : '';

  return (
    <Modal
      open
      centeredOnPhone
      titleId={`${id}-title`}
      title={already ? 'Hike already finished' : (missing ? 'Hike not found' : (isCancel ? 'Cancel this hike?' : 'End your hike?'))}
      subtitle={already ? `This hike is already ${finalStatus}${finalTime}.` : (missing ? 'This hike cannot be found. Reload the page.' : subtitle)}
      isPending={pending}
      onCancel={onCancel}
      onSubmit={() => already || missing ? onCancel() : onFinish(isCancel ? 'cancel' : 'back')}
      actions={already || missing ? <Button size="small" onClick={onCancel}>Close</Button> : isCancel ? (
        <>
          <Button variant="outline" size="small" disabled={pending} onClick={onCancel}>Keep the hike</Button>
          <Button type="submit" size="small" variant="danger" disabled={pending}>{pending ? 'Cancelling…' : (error ? 'Try again' : 'Cancel hike')}</Button>
        </>
      ) : <Button variant="outline" size="small" disabled={pending} onClick={onCancel}>Not now</Button>}
    >
      <div className={styles.body}>
        {error?.kind === 'failed' && <Alert>{error.message}</Alert>}
        {error?.kind === 'missing' && <Alert>This hike cannot be found. Reload the page.</Alert>}
        {error?.kind === 'already' && <Alert variant="info">This hike is already {finalStatus}{finalTime}.</Alert>}
        {!isCancel && !already && !missing && (
          <div className={styles.options}>
            <button type="button" className={styles.option} disabled={pending} onClick={() => onFinish('back')}>
              <strong>{pending === 'back' ? 'Saving…' : 'I’m back safely'}</strong><span>I went and I am back.</span>
            </button>
            <button type="button" className={styles.option} disabled={pending} onClick={() => onFinish('didnt-leave')}>
              <strong>{pending === 'didnt-leave' ? 'Saving…' : 'I didn’t leave'}</strong><span>I never set off.</span>
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
