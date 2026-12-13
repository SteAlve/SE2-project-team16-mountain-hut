import { useEffect, useRef, useState } from 'react';
import { listHikeAlerts } from '../api/staff.js';
import { scheduleHikeRefresh } from './scheduleHikeRefresh.js';

const STORAGE_PREFIX = 'quota.dismissedHikeAlert.';
const EMPTY = { overdue: [], returned: [] };

function isDismissed(id) {
  try {
    return localStorage.getItem(STORAGE_PREFIX + id) === '1';
  } catch {
    return false;
  }
}

function withoutDismissed(alerts, dismissed) {
  const unseen = ({ alertId }) => !dismissed.has(alertId) && !isDismissed(alertId);
  return { overdue: alerts.overdue.filter(unseen), returned: alerts.returned.filter(unseen) };
}

// Mounted for the staff session, across page changes.
export function useStaffHikeAlerts() {
  const [alerts, setAlerts] = useState(EMPTY);
  const dismissed = useRef(new Set());

  useEffect(() => {
    let request;
    async function poll() {
      request?.abort();
      const current = new AbortController();
      request = current;
      try {
        const snapshot = await listHikeAlerts(current.signal);
        if (!current.signal.aborted) setAlerts(withoutDismissed(snapshot, dismissed.current));
      } catch (error) {
        if (!current.signal.aborted && (error.status === 401 || error.status === 403)) setAlerts(EMPTY);
        // A temporary failure is retried at the next check.
      }
    }

    function onStorage(event) {
      if (event.key?.startsWith(STORAGE_PREFIX) && event.newValue === '1') {
        setAlerts((previous) => withoutDismissed(previous, dismissed.current));
      }
    }

    const stop = scheduleHikeRefresh(poll);
    window.addEventListener('storage', onStorage);
    return () => {
      request?.abort();
      stop();
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  function dismiss(rows) {
    for (const { alertId } of rows) {
      dismissed.current.add(alertId);
      try {
        localStorage.setItem(STORAGE_PREFIX + alertId, '1');
      } catch {
        // Keep dismissal for this session when persistent storage is unavailable.
      }
    }
    setAlerts((previous) => withoutDismissed(previous, dismissed.current));
  }

  return { alerts, dismiss };
}
