import { Router } from 'express';
import { getAIProvider } from '../ai/aiRegistry.js';
import { prisma } from '../database/prisma.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { isRedisConnected } from '../services/redisService.js';
import { demoSimulator } from '../simulator/demoSimulator.js';
import { wsHub } from '../websocket/wsHub.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

adminRouter.get('/status', async (_req, res, next) => {
  try {
    const [demoMatch, userCount, ballCount, predictionCount, chatCount, recentBalls] =
      await Promise.all([
        prisma.match.findUnique({ where: { id: 'demo' } }),
        prisma.user.count(),
        prisma.ball.count({ where: { matchId: 'demo' } }),
        prisma.prediction.count({ where: { matchId: 'demo' } }),
        prisma.chatMessage.count({ where: { matchId: 'demo' } }),
        prisma.ball.findMany({
          where: { matchId: 'demo' },
          orderBy: { seq: 'desc' },
          take: 15,
        }),
      ]);

    res.status(200).json({
      simulator: demoSimulator.getStatus(),
      websocket: {
        connectedClients: wsHub.getConnectedCount(),
        demoClients: wsHub.getConnectedCount('demo'),
      },
      infrastructure: {
        redisConnected: isRedisConnected(),
        aiProvider: getAIProvider().name,
        aiConfigured: getAIProvider().isConfigured(),
      },
      counts: {
        users: userCount,
        balls: ballCount,
        predictions: predictionCount,
        chatMessages: chatCount,
      },
      match: demoMatch,
      recentBalls,
    });
  } catch (err) {
    next(err);
  }
});
