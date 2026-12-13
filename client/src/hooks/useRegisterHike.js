/**
 * HOOKS: the two-step hike registration flow (MH-20 and MH-23).
 * Keeps the route and dates while switching between the form and review. `review` validates the hike locally.
 * `save` revalidates it and sends the confirmed party from useHikePartyDraft with the hike in one request.
 *
 *   values           { destination, route, departureDay, departureTime, returnDay, returnTime }
 *   set(field, value) changes one value
 *   popularId        the popular hike chosen, or null; choosePopular(hike) fills the route, the passage points and
 *                    the destination (the times stay as they are)
 *   points           the passage points, in order: [{ id, text }]
 *   addPoint(), changePoint(id, text), removePoint(id)
 *   route            the dragging of the points: { attachList, scrollToEnd, drag, handleProps }, see useRouteDrag
 *   errors           the message under each field that needs attention, once a save was tried: { destination,
 *                    route, departure, return }. A departure in the past is one of them, also when the server says it (400)
 *   alert            the red note of the dialog when the server refused the hike, or null
 *   refusals         failed validations and saves, so the first invalid field can be focused on the form
 *   isPending        true while the request runs
 *   stepsDone        which steps of the form are filled: { popular, when, route }
 *   review()         validates the hike before opening the review
 *   save(party)      validates again and sends the hike and party together
 */
import { useRef, useState } from 'react';
import { registerHike } from '../api/hikes.js';
import { buildPartyRequest } from '../lib/hikeParty.js';
import {
  buildHikeRequest,
  isPastDepartureFailure,
  movePoint,
  PAST_DEPARTURE,
  POINTS_MAX,
  registerFailure,
  validateHike,
} from '../lib/hikes.js';
import { useRouteDrag } from './useRouteDrag.js';

const EMPTY = { destination: '', route: '', departureDay: '', departureTime: '', returnDay: '', returnTime: '' };

export function useRegisterHike({ onRegistered }) {
  const [values, setValues] = useState(EMPTY);
  const [popularId, setPopularId] = useState(null);
  const [points, setPoints] = useState([]);
  const [tried, setTried] = useState(false);
  const [alert, setAlert] = useState(null);
  // The server said the departure is in the past: shown under the departure until it is changed.
  const [pastForServer, setPastForServer] = useState(false);
  const [refusals, setRefusals] = useState(0);
  const [isPending, setIsPending] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const pending = useRef(false);
  const lastId = useRef(0);
  const newPoint = (text = '') => ({ id: ++lastId.current, text });

  const route = useRouteDrag({
    count: points.length,
    onMove: (from, to) => setPoints((list) => movePoint(list, from, to)),
  });

  // The note of a refusal talks about the choices as they were: an edit takes it away.
  const set = (field, value) => {
    setAlert(null);
    if (field.startsWith('departure')) setPastForServer(false);
    setValues((current) => ({ ...current, [field]: value }));
  };

  const choosePopular = (hike) => {
    setAlert(null);
    setPopularId(hike.id);
    setValues((current) => ({ ...current, destination: hike.destination, route: hike.route }));
    setPoints(hike.passagePoints.map((text) => newPoint(text)));
  };

  const addPoint = () => {
    if (points.length >= POINTS_MAX) return;
    setAlert(null);
    setPoints((list) => [...list, newPoint()]);
    route.scrollToEnd();
  };

  const changePoint = (id, text) => {
    setAlert(null);
    setPoints((list) => list.map((point) => (point.id === id ? { ...point, text } : point)));
  };

  const removePoint = (id) => {
    setAlert(null);
    setPoints((list) => list.filter((point) => point.id !== id));
  };

  // Once a save was tried, the messages follow the form: they go away as each field is fixed.
  const checked = tried ? validateHike(values) : {};
  const errors = pastForServer && !checked.departure ? { ...checked, departure: PAST_DEPARTURE } : checked;

  const review = () => {
    setTried(true);
    setAlert(null);
    if (pastForServer || Object.keys(validateHike(values)).length > 0) {
      setRefusals((count) => count + 1);
      return;
    }
    setReviewing(true);
  };

  const back = () => {
    if (pending.current) return;
    setAlert(null);
    setReviewing(false);
  };

  const save = async (party) => {
    if (pending.current || !reviewing) return;
    setAlert(null);
    const invalid = Object.values(validateHike(values))[0];
    if (invalid || pastForServer) {
      setAlert(`${invalid ?? PAST_DEPARTURE} Go back to update your hike.`);
      setRefusals((count) => count + 1);
      return 'invalid';
    }
    pending.current = true;
    setIsPending(true);
    try {
      const hike = await registerHike({ ...buildHikeRequest(values, points), ...buildPartyRequest(party) });
      onRegistered(hike);
      return 'done';
    } catch (failure) {
      if (failure.status === 401) return 'login';
      setRefusals((count) => count + 1);
      if (isPastDepartureFailure(failure)) {
        setPastForServer(true);
        setAlert(`${PAST_DEPARTURE} Go back to change the departure. Nothing has been saved.`);
      } else setAlert(registerFailure(failure));
      return 'failed';
    } finally {
      pending.current = false;
      setIsPending(false);
    }
  };

  return {
    values,
    set,
    popularId,
    choosePopular,
    points,
    addPoint,
    changePoint,
    removePoint,
    canAddPoint: points.length < POINTS_MAX,
    route,
    errors,
    alert,
    refusals,
    isPending,
    reviewing,
    review,
    back,
    hike: { ...buildHikeRequest(values, points), start: null },
    stepsDone: {
      popular: popularId !== null,
      when: Boolean(values.departureDay && values.departureTime && values.returnDay && values.returnTime),
      route: values.route.trim() !== '',
    },
    save,
  };
}
