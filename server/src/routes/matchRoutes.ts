import { Router } from 'express';
import {
  handleAdminSimulate,
  handleAskMatch,
  handleGetBalls,
  handleGetChat,
  handleGetLeaderboard,
  handleGetMatch,
  handleGetMyPredictions,
  handleGetScorecard,
  handleListMatches,
  handlePostChat,
  handleSubmitPrediction,
} from '../controllers/matchController.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

export const matchRouter = Router();

matchRouter.get('/', handleListMatches);
matchRouter.get('/:id', handleGetMatch);
matchRouter.get('/:id/scorecard', handleGetScorecard);
matchRouter.get('/:id/balls', handleGetBalls);
matchRouter.get('/:id/leaderboard', handleGetLeaderboard);
matchRouter.get('/:id/predictions', requireAuth, handleGetMyPredictions);
matchRouter.post('/:id/predictions', requireAuth, handleSubmitPrediction);
matchRouter.get('/:id/chat', handleGetChat);
matchRouter.post('/:id/chat', requireAuth, handlePostChat);
matchRouter.post('/:id/ask', handleAskMatch);
matchRouter.post('/:id/simulate', requireAuth, requireAdmin, handleAdminSimulate);
