/**
 * Controllers of the hikes: the hiker registers and lists their own (MH-20) and finishes one (MH-22), the
 * staff lists the active hikes of all hikers (MH-21) and the alerts of the hikes that are not back (MH-24). requireAuth has already put the logged-in user in
 * req.user.
 */
import {
  parseFinishHike, parseRegisterHike, toActiveHikeDto, toHikeAlertsDto, toMyHikeDto,
} from '../dto/hikes.js';

// POST /api/hikes: the hiker registers a hike; the answer is the saved hike.
export const makeRegisterHikeController = ({ registerHikeAndNotify }) => async (req, res) => {
  const input = parseRegisterHike(req.body);
  const hike = await registerHikeAndNotify({ user: req.user, ...input });
  res.status(201).json(toMyHikeDto(hike));
};

// GET /api/hikes: the hikes of the logged-in hiker, in order of departure, each with its status.
export const makeListMyHikesController = ({ listMyHikes }) => async (req, res) => {
  const hikes = await listMyHikes({ user: req.user });
  res.status(200).json(hikes.map(toMyHikeDto));
};

// POST /api/hikes/:hikeId/finish: the hiker finishes one of their hikes; the answer is the hike, Completed or
// Cancelled (MH-22).
export const makeFinishHikeController = ({ finishHike }) => async (req, res) => {
  const input = parseFinishHike(req.params, req.body);
  const hike = await finishHike({ user: req.user, ...input });
  res.status(200).json(toMyHikeDto(hike));
};

// GET /api/staff/hikes/active: the hikes in progress of all hikers, the soonest expected return first.
export const makeListActiveHikesController = ({ listActiveHikes }) => async (req, res) => {
  const hikes = await listActiveHikes({ user: req.user });
  res.status(200).json(hikes.map(toActiveHikeDto));
};

// GET /api/staff/hike-alerts: the overdue hikes and the hikers who came back, for the pop-up of the staff (MH-24).
export const makeListHikeAlertsController = ({ listHikeAlerts }) => async (req, res) => {
  const alerts = await listHikeAlerts({ user: req.user });
  res.status(200).json(toHikeAlertsDto(alerts));
};
