/**
 * HOOKS: the "My hikes" page (MH-20, MH-22 and MH-23).
 * Loads the hiker's trips, groups them by server status and coordinates registration, finishing and party edits.
 * `reload` ignores older responses and runs again at the next planned departure. The selected tab stays in place
 * during a list refresh. An open party editor can still show the saved hike if the server refuses its update.
 *
 * `newHikeId` opens the route of a newly registered hike. `expandedPartyIds` tracks the independent party disclosures.
 * `hutTime` controls Edit eligibility while the list reloads. `notice` confirms the latest successful operation.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { finishHike, listMyHikes, updateHikeParty } from '../api/hikes.js';
import { GENERIC, hutMoment } from '../lib/changeBooking.js';
import { buildPartyRequest, canEditParty, partyUpdateFailure } from '../lib/hikeParty.js';
import { finishFailure, hikeGroups, registeredNotice, sortHikes } from '../lib/hikes.js';
import { scheduleHikeDeparture } from './scheduleHikeRefresh.js';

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
  const [expandedPartyIds, setExpandedPartyIds] = useState(() => new Set());
  const [hutTime, setHutTime] = useState(() => hutMoment(new Date()));
  const savingParty = useRef(false);
  // The number of the last load asked for: an answer of an older one is ignored.
  const lastLoad = useRef(0);

  // Resolves to true when this call loaded the list, false when it failed or a newer load replaced it.
  // The state changes only when the answer arrives, so the first load can be this one too.
  const reload = useCallback(() => {
    const mine = ++lastLoad.current;
    const requestedAt = hutMoment(new Date());
    return listMyHikes().then(
      (list) => {
        if (mine !== lastLoad.current) return false;
        setHikes(list);
        // An answer to a request sent before departure may still show Planned when it arrives.
        setHutTime((current) => current < requestedAt ? requestedAt : current);
        const groups = hikeGroups(list);
        setTab((current) => current ?? (groups.inProgress.length ? 'inProgress' : 'planned'));
        setAlert(null);
        return true;
      },
      (error) => {
        if (mine === lastLoad.current) {
          if (error.status === 401) setLoggedOut(true);
          else setAlert(error.status === 403 ? error.message : GENERIC);
        }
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

  // Hide Edit immediately, then let the server move the hike to its new status group.
  const nextDeparture = hikes?.find((hike) => canEditParty(hike, hutTime))?.departureAt;
  useEffect(() => {
    if (!nextDeparture) return undefined;
    return scheduleHikeDeparture(nextDeparture, () => {
      setHutTime(hutMoment(new Date()));
      void reload();
    });
  }, [nextDeparture, reload]);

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

  const setPartyExpanded = (id, expanded) => setExpandedPartyIds((current) => {
    const next = new Set(current);
    if (expanded) next.add(id);
    else next.delete(id);
    return next;
  });

  const saveParty = async (party) => {
    if (!editing || savingParty.current || ['locked', 'missing'].includes(partyError?.kind)) return;
    savingParty.current = true;
    setPartyPending(true);
    setPartyError(null);
    try {
      const saved = await updateHikeParty(editing.id, buildPartyRequest(party));
      replaceHike(saved);
      setPartyExpanded(saved.id, true);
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
    editing, partyError, partyPending, hutTime, openParty, closeParty, saveParty, expandedPartyIds, setPartyExpanded,
  };
}
