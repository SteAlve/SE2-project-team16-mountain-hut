/**
 * Routes of the hikes (MH-20, MH-22, MH-23). They need a logged-in user (which role may register or finish a
 * hike, or update its party, is decided by the use case).
 */
import { Router } from 'express';

export const makeHikesRouter = ({
  registerHikeController, listMyHikesController, finishHikeController, updateHikePartyController, requireAuth,
}) => {
  const router = Router();
  router.post('/hikes', requireAuth, registerHikeController);
  router.get('/hikes', requireAuth, listMyHikesController);
  router.post('/hikes/:hikeId/finish', requireAuth, finishHikeController);
  router.put('/hikes/:hikeId/party', requireAuth, updateHikePartyController);
  return router;
};
