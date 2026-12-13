/**
 * API: the hikes of a hiker, one function per endpoint (see docs/openapi.json, tag "Hikes", stories MH-20 and MH-22).
 * Needs a logged-in hiker: the session cookie is sent by the browser.
 */
import { request } from './request.js';

export const registerHike = ({ destination, route, passagePoints, departureAt, returnAt, partySize = null, partyMembers = [] }) =>
  request('/hikes', {
    method: 'POST',
    body: JSON.stringify({ destination, route, passagePoints, departureAt, returnAt, partySize, partyMembers }),
  });

// Includes the saved party and current status of each hike, in departure order.
export const listMyHikes = () => request('/hikes');

export const updateHikeParty = (hikeId, { partySize, partyMembers }) => request(`/hikes/${encodeURIComponent(hikeId)}/party`, {
  method: 'PUT',
  body: JSON.stringify({ partySize, partyMembers }),
});

// Finishes a hike. The server decides whether it is COMPLETED or CANCELLED from the current minute.
export const finishHike = (hikeId) => request(`/hikes/${encodeURIComponent(hikeId)}/finish`, {
  method: 'POST',
  body: JSON.stringify({}),
});
