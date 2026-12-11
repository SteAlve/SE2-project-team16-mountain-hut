/**
 * HOOKS: the "My hikes" page (story MH-20, mockup docs/mockups/register-a-hike).
 * Loads the hikes of the logged-in hiker and keeps the "Register a hike" dialog.
 *
 *   hikes        the hikes in order of departure, or null while they load
 *   isLoading    true until the first answer
 *   alert        the message of a failed load, or null
 *   loggedOut    true when the server says nobody is logged in (401): the page goes to the login
 *   notice       the note after a registration, or null
 *   newHikeId    the id of the hike just registered, or null: its card shows its passage points open
 *   registering  true while the dialog is open; openRegister(), closeRegister()
 *   registered(hike, email)  a hike was saved: closes the dialog, puts it in its place in the list at once, shows the
 *                note and loads the list again, so the list is the server's
 *   reload()     loads the list again; only the last load counts, so an older answer that arrives late does not bring
 *                back an old list
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { finishHike, listMyHikes } from '../api/hikes.js';
import { GENERIC } from '../lib/changeBooking.js';
import { finishFailure, hikeGroups, registeredNotice, sortHikes } from '../lib/hikes.js';

export function useMyHikes() {
  const [hikes, setHikes] = useState(null);
  const [alert, setAlert] = useState(null);
  const [loggedOut, setLoggedOut] = useState(false);
  const [notice, setNotice] = useState(null);
  const [newHikeId, setNewHikeId] = useState(null);
  const [registering, setRegistering] = useState(false);
  const [tab, setTab] = useState(null);
  const [finishing, setFinishing] = useState(null);
  const [finishError, setFinishError] = useState(null);
  const [finishPending, setFinishPending] = useState(null);
  // The number of the last load asked for: an answer of an older one is ignored.
  const lastLoad = useRef(0);

  // Resolves to true when this call loaded the list, false when it failed or a newer load replaced it.
  // The state changes only when the answer arrives, so the first load can be this one too.
  const reload = useCallback(() => {
    const mine = ++lastLoad.current;
    return listMyHikes().then(
      (list) => {
        if (mine !== lastLoad.current) return false;
        setHikes(list);
        const groups = hikeGroups(list);
        setTab((current) => current ?? (groups.inProgress.length ? 'inProgress' : 'planned'));
        setAlert(null);
        return true;
      },
      (error) => {
        if (mine !== lastLoad.current) return false;
        if (error.status === 401) setLoggedOut(true);
        else setAlert(error.status === 403 ? error.message : GENERIC);
        return false;
      },
    );
  }, []);

  // The first load is a reload like the others.
  useEffect(() => {
    const load = lastLoad;
    reload();
    // After the page is left no answer is wanted any more.
    return () => { load.current += 1; };
  }, [reload]);

  const registered = async (hike, email) => {
    setRegistering(false);
    setNotice(registeredNotice(hike, email));
    setNewHikeId(hike.id);
    setTab(hike.status === 'IN_PROGRESS' ? 'inProgress' : 'planned');
    setHikes((current) => sortHikes([...(current ?? []), hike]));
    await reload();
  };

  const openFinish = (hike, action) => { setFinishError(null); setFinishing({ hike, action }); };
  const closeFinish = () => {
    if (finishPending) return;
    setFinishing(null);
    setFinishError(null);
    if (finishError?.kind === 'already' || finishError?.kind === 'missing') {
      if (finishError.kind === 'already') setTab('finished');
      reload();
    }
  };
  const finish = async (choice = 'back') => {
    if (!finishing || finishPending) return;
    setFinishPending(choice); setFinishError(null);
    try {
      const saved = await finishHike(finishing.hike.id);
      setHikes((current) => current.map((hike) => hike.id === saved.id ? saved : hike));
      setFinishing(null); setTab('finished'); setNotice(saved.status === 'CANCELLED'
        ? `Your hike to ${saved.destination} is cancelled.`
        : (finishing.action === 'cancel'
          ? `Your hike to ${saved.destination} had already started, so it is completed, not cancelled.`
          : (choice === 'didnt-leave' ? `Your hike to ${saved.destination} is ended.` : `Welcome back! Your hike to ${saved.destination} is completed.`)));
      await reload();
    } catch (error) {
      const failure = finishFailure(error, finishing.action);
      if (failure.kind === 'loggedOut') setLoggedOut(true);
      else setFinishError(failure);
    } finally { setFinishPending(null); }
  };

  return {
    hikes,
    isLoading: hikes === null && alert === null && !loggedOut,
    alert,
    loggedOut,
    notice,
    newHikeId,
    registering,
    openRegister: () => { setNotice(null); setRegistering(true); },
    closeRegister: () => setRegistering(false),
    registered,
    reload,
    groups: hikeGroups(hikes ?? []), tab, setTab, finishing, finishError, finishPending,
    openFinish, closeFinish, finish,
  };
}
