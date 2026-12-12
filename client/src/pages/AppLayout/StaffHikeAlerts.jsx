import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../../components/Button/Button.jsx';
import { Modal } from '../../components/Modal/Modal.jsx';
import { useStaffHikeAlerts } from '../../hooks/useStaffHikeAlerts.js';
import { PAGES } from '../../lib/roles.js';
import styles from './StaffHikeAlerts.module.css';

function AlertRow({ alert, returned }) {
  const moment = returned ? alert.finishedAt : alert.returnAt;
  const delay = alert.isLast ? '6 h · last alert' : `${alert.hoursLate} h late`;
  return (
    <li className={styles.row} data-returned={returned || undefined}>
      <div className={styles.details}>
        <strong>{alert.hiker.firstName} {alert.hiker.lastName}</strong>
        <span className={styles.destination}>
          {alert.destination} · {returned ? 'back at' : 'back by'} <time dateTime={moment}>{moment.slice(11, 16)}</time>
        </span>
      </div>
      <span className={styles.badge}>{returned ? 'Safe' : delay}</span>
    </li>
  );
}

export function StaffHikeAlerts() {
  const { alerts, dismiss } = useStaffHikeAlerts();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  // Show resolved emergencies first when both kinds arrive together.
  const returned = alerts.returned.length > 0;
  const rows = returned ? alerts.returned : alerts.overdue;
  const close = () => dismiss(rows);
  const viewActiveHikes = () => {
    close();
    navigate(PAGES.activeHikes.path);
  };
  const title = returned ? 'Hiker returned' : (rows.length === 1 ? 'Overdue hiker' : 'Overdue hikers');
  return (
    <Modal
      open={rows.length > 0}
      centeredOnPhone
      className={styles.dialog}
      titleId="staff-hike-alert-title"
      title={title}
      subtitle={returned ? 'The emergency is solved: you can stop any safety procedure you have started.'
        : 'Not back 2 hours or more after the expected time.'}
      onCancel={close}
      onSubmit={close}
      actions={
        <div className={styles.actions}>
          <Button size="small" variant="outline" onClick={close}>Close</Button>
          {!returned && pathname !== PAGES.activeHikes.path && (
            <Button size="small" onClick={viewActiveHikes}>View active hikes</Button>
          )}
        </div>
      }
    >
      <ul className={styles.list} aria-live="polite">
        {rows.map((alert) => <AlertRow key={alert.alertId} alert={alert} returned={returned} />)}
      </ul>
    </Modal>
  );
}
