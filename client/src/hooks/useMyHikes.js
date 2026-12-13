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
import { finishHike, listMyHikes, updateHikeParty } from '../api/hikes.js';
import { GENERIC, hutInstant, hutMoment } from '../lib/changeBooking.js';
import { buildPartyRequest, canEditParty, partyUpdateFailure } from '../lib/hikeParty.js';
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
  const [editing, setEditing] = useState(null);
  const [partyError, setPartyError] = useState(null);
  const [partyPending, setPartyPending] = useState(false);
  const [hutTime, setHutTime] = useState(() => hutMoment(new Date()));
  const savingParty = useRef(false);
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
        setHutTime(hutMoment(new Date()));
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

  // Hide party editing at the next departure even when the page stays open without a list reload.
  const nextDeparture = hikes?.find((hike) => canEditParty(hike, hutTime))?.departureAt;
  useEffect(() => {
    if (!nextDeparture) return undefined;
    const departure = hutInstant(nextDeparture.slice(0, 10), nextDeparture.slice(11)).getTime();
    const delay = Math.min(Math.max(0, departure - Date.now()), 2_147_483_647);
    const timer = setTimeout(() => setHutTime(hutMoment(new Date())), delay);
    return () => clearTimeout(timer);
  }, [nextDeparture, hutTime]);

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

  const openParty = (hike) => {
    if (!canEditParty(hike, hutMoment(new Date()))) {
      reload();
      return;
    }
    setPartyError(null);
    setEditing(hike);
  };

  const closeParty = () => {
    if (savingParty.current) return;
    setEditing(null);
    setPartyError(null);
  };

  const replaceHike = (saved) => setHikes((current) => current.map((hike) => hike.id === saved.id ? saved : hike));

  const saveParty = async (party) => {
    if (!editing || savingParty.current || ['locked', 'missing'].includes(partyError?.kind)) return;
    savingParty.current = true;
    setPartyPending(true);
    setPartyError(null);
    try {
      const saved = await updateHikeParty(editing.id, buildPartyRequest(party));
      replaceHike(saved);
      setEditing(null);
      setNotice(`Party details for your hike to ${saved.destination} have been updated.`);
      reload();
    } catch (error) {
      const failure = partyUpdateFailure(error);
      if (failure.kind === 'loggedOut') {
        setLoggedOut(true);
        return;
      }
      setPartyError(failure);
      if (failure.kind === 'locked' && failure.hike) {
        replaceHike(failure.hike);
        setEditing(failure.hike);
      }
      if (failure.kind === 'locked' || failure.kind === 'missing') reload();
    } finally {
      savingParty.current = false;
      setPartyPending(false);
    }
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
    editing, partyError, partyPending, hutTime, openParty, closeParty, saveParty,
  };
}
