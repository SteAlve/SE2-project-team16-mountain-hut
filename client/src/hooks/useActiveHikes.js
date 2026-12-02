/**
 * HOOKS: the "Active hikes" page of the staff (story MH-21, mockup docs/mockups/active-hikes).
 * Loads the active hikes of all hikers when the page opens, again every 5 minutes, and when Refresh is pressed.
 *
 *   hikes        the hikes by expected return time, or null while they load
 *   isLoading    true until the first answer
 *   isRefreshing true while the load asked by Refresh is on its way
 *   updatedAt    the Date of the last load that succeeded, or null
 *   alert        the message of a failed load, or null: the list stays as it was
 *   loggedOut    true when the server says nobody is logged in (401): the page goes to the login
 *   refresh()    loads the list again now; only the last load counts, so a late older answer is ignored
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { listActiveHikes } from '../api/staff.js';
import { REFRESH_MS } from '../lib/activeHikes.js';
import { GENERIC } from '../lib/changeBooking.js';

export function useActiveHikes() {
  const [hikes, setHikes] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [alert, setAlert] = useState(null);
  const [loggedOut, setLoggedOut] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  // The number of the last load asked for: an answer of an older one is ignored.
  const lastLoad = useRef(0);

  // A load: the first one, the automatic ones, and the one of Refresh.
  const load = useCallback(() => {
    const mine = ++lastLoad.current;
    return listActiveHikes().then(
      (list) => {
        if (mine !== lastLoad.current) return;
        setHikes(list);
        setUpdatedAt(new Date());
        setAlert(null);
        setIsRefreshing(false);
      },
      (error) => {
        if (mine !== lastLoad.current) return;
        if (error.status === 401) setLoggedOut(true);
        else setAlert(error.status === 403 ? error.message : GENERIC);
        setIsRefreshing(false);
      },
    );
  }, []);

  // The first load, then one every 5 minutes. After the page is left no answer is wanted any more.
  useEffect(() => {
    const loads = lastLoad;
    void load(); // load() handles its own errors (SonarQube S9383)
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      clearInterval(timer);
      loads.current += 1;
    };
  }, [load]);

  // Refresh: the button is disabled until the answer arrives.
  const refresh = () => {
    setIsRefreshing(true);
    return load();
  };

  return {
    hikes,
    isLoading: hikes === null && alert === null && !loggedOut,
    isRefreshing,
    updatedAt,
    alert,
    loggedOut,
    refresh,
  };
}
