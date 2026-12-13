/**
 * API: register, list and finish the authenticated hiker's trips, and replace the party of a planned hike.
 * See docs/openapi.json, tag "Hikes" (MH-20, MH-22 and MH-23). Responses include the server's status and saved party.
 */
import { request } from './request.js';

export const registerHike = ({ destination, route, passagePoints, departureAt, returnAt, partySize = null, partyMembers = [] }) =>
  request('/hikes', {
    method: 'POST',
    body: JSON.stringify({ destination, route, passagePoints, departureAt, returnAt, partySize, partyMembers }),
  });

// Includes the saved party and current status of each hike, in departure order.
export const listMyHikes = () => request('/hikes');

// Replaces both party fields. A departure or finish conflict includes the current saved hike in the error details.
export const updateHikeParty = (hikeId, { partySize, partyMembers }) => request(`/hikes/${encodeURIComponent(hikeId)}/party`, {
  method: 'PUT',
  body: JSON.stringify({ partySize, partyMembers }),
});

// Finishes a hike. The server decides whether it is COMPLETED or CANCELLED from the current minute.
export const finishHike = (hikeId) => request(`/hikes/${encodeURIComponent(hikeId)}/finish`, {
  method: 'POST',
  body: JSON.stringify({}),
});
