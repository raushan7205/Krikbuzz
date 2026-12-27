import { prisma } from '../database/prisma.js';
import { publishMatchBroadcast } from '../services/redisService.js';
import { logger } from '../utils/logger.js';
import { wsHub } from '../websocket/wsHub.js';
import { getAIProvider } from './aiRegistry.js';
import type { BallCommentaryInput } from './types.js';

export function enqueueBallCommentary(
  matchId: string,
  seq: number,
  ballInput: BallCommentaryInput
): void {
  // Schedule asynchronously on next tick so ball persistence & broadcast are never blocked
  setImmediate(() => {
    void processBallCommentary(matchId, seq, ballInput);
  });
}

export async function processBallCommentary(
  matchId: string,
  seq: number,
  ballInput: BallCommentaryInput
): Promise<string> {
  const provider = getAIProvider();
  const isAiGenerated = provider.isConfigured();

  let commentary: string;
  try {
    commentary = await provider.generateCommentary(ballInput);
  } catch (err) {
    logger.warn('Commentary generation failed unexpectedly', {
      matchId,
      seq,
      error: err instanceof Error ? err.message : String(err),
    });
    commentary = `${ballInput.bowler} to ${ballInput.batsman}, ${ballInput.totalRuns} run${ballInput.totalRuns === 1 ? '' : 's'}.`;
  }

  try {
    await prisma.ball.update({
      where: {
        matchId_seq: { matchId, seq },
      },
      data: { commentary },
    });

    const event = {
      type: 'commentary' as const,
      seq,
      matchId,
      commentary,
      isAiGenerated,
    };

    wsHub.broadcast(matchId, event);
    void publishMatchBroadcast(matchId, event);
  } catch (err) {
    logger.warn('Failed to persist or broadcast commentary', {
      matchId,
      seq,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  return commentary;
}
