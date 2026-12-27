import { Prisma } from '@prisma/client';
import { enqueueBallCommentary } from '../ai/commentaryService.js';
import { enqueueInningsSummary } from '../ai/inningsSummaryService.js';
import { prisma } from '../database/prisma.js';
import { publishMatchBroadcast } from '../services/redisService.js';
import { NotFoundError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { wsHub, type BallBroadcastPayload } from '../websocket/wsHub.js';
import {
  calculateRunRate,
  formatOvers,
  generateRealisticBallOutcome,
  MAX_OVERS_PER_INNINGS,
  MAX_WICKETS,
  scorePredictionBucket,
  shouldSwapStrike,
  type BallOutcome,
} from './cricketRules.js';

interface CreaseState {
  striker: string;
  nonStriker: string;
  bowler: string;
}

async function resolveCreaseState(
  tx: Prisma.TransactionClient,
  matchId: string,
  cycle: number,
  innings: number,
  battingTeam: string,
  bowlingTeam: string,
  currentOver: number
): Promise<CreaseState> {
  const [batters, bowlers, inningsBalls] = await Promise.all([
    tx.player.findMany({
      where: { team: battingTeam },
      orderBy: { battingOrder: 'asc' },
    }),
    tx.player.findMany({
      where: { team: bowlingTeam, isBowler: true },
      orderBy: { battingOrder: 'asc' },
    }),
    tx.ball.findMany({
      where: { matchId, cycle, innings },
      orderBy: { seq: 'asc' },
      select: {
        over: true,
        batterRuns: true,
        extras: true,
        totalRuns: true,
        wickets: true,
        isLegal: true,
        deliveryType: true,
      },
    }),
  ]);

  const fallbackBatters =
    batters.length >= 2
      ? batters.map((p) => p.name)
      : ['Batter 1', 'Batter 2', 'Batter 3', 'Batter 4', 'Batter 5', 'Batter 6'];
  const fallbackBowlers =
    bowlers.length >= 1 ? bowlers.map((p) => p.name) : ['Bowler 1', 'Bowler 2'];

  let striker = fallbackBatters[0];
  let nonStriker = fallbackBatters[1];
  let nextBatterIdx = 2;
  let legalCount = 0;

  for (const b of inningsBalls) {
    if (b.isLegal) {
      legalCount += 1;
    }

    if (b.wickets > 0) {
      if (nextBatterIdx < fallbackBatters.length) {
        striker = fallbackBatters[nextBatterIdx];
        nextBatterIdx += 1;
      }
    } else {
      const swap = shouldSwapStrike({
        batterRuns: b.batterRuns,
        extras: b.extras,
        totalRuns: b.totalRuns,
        wickets: b.wickets,
        isLegal: b.isLegal,
        deliveryType: b.deliveryType as BallOutcome['deliveryType'],
      });
      if (swap) {
        [striker, nonStriker] = [nonStriker, striker];
      }
    }

    if (b.isLegal && legalCount % 6 === 0) {
      [striker, nonStriker] = [nonStriker, striker];
    }
  }

  const bowler = fallbackBowlers[currentOver % fallbackBowlers.length];
  return { striker, nonStriker, bowler };
}

export async function simulateNextDelivery(
  matchId: string,
  forcedOutcome?: BallOutcome
): Promise<BallBroadcastPayload> {
  const txResult = await prisma.$transaction(async (tx) => {
    // Acquire row-level lock on Match to strictly serialize ball sequence & prediction locking
    await tx.$queryRaw`SELECT id FROM "Match" WHERE id = ${matchId} FOR UPDATE`;

    let match = await tx.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new NotFoundError(`Match "${matchId}" not found`);
    }

    // If previous match cycle completed, start a fresh cycle while keeping seq monotonically increasing
    const maxLegal = MAX_OVERS_PER_INNINGS * 6;
    const isInnings2Done =
      match.currentInnings === 2 &&
      (match.legalBalls >= maxLegal ||
        match.totalWickets >= MAX_WICKETS ||
        (match.targetRuns !== null && match.totalRuns >= match.targetRuns));

    if (match.status === 'completed' || isInnings2Done) {
      match = await tx.match.update({
        where: { id: matchId },
        data: {
          status: 'live',
          cycle: match.cycle + 1,
          currentInnings: 1,
          currentOver: 0,
          currentBall: 0,
          totalRuns: 0,
          totalWickets: 0,
          legalBalls: 0,
          targetRuns: null,
          innings1Runs: null,
          innings1Wickets: null,
          innings1Overs: null,
          battingTeam: match.teamA,
          bowlingTeam: match.teamB,
        },
      });
    }

    const crease = await resolveCreaseState(
      tx,
      match.id,
      match.cycle,
      match.currentInnings,
      match.battingTeam,
      match.bowlingTeam,
      match.currentOver
    );

    const outcome = forcedOutcome ?? generateRealisticBallOutcome();
    const ballOver = match.currentOver;
    const ballNumber = outcome.isLegal ? match.currentBall + 1 : Math.max(1, match.currentBall);
    const newSeq = match.lastSeq + 1;
    const newLegalBalls = outcome.isLegal ? match.legalBalls + 1 : match.legalBalls;
    const newTotalRuns = match.totalRuns + outcome.totalRuns;
    const newTotalWickets = Math.min(MAX_WICKETS, match.totalWickets + outcome.wickets);
    const newCurrentOver = Math.floor(newLegalBalls / 6);
    const newCurrentBall = newLegalBalls % 6;

    const createdBall = await tx.ball.create({
      data: {
        matchId: match.id,
        cycle: match.cycle,
        seq: newSeq,
        innings: match.currentInnings,
        over: ballOver,
        ball: ballNumber,
        batsman: crease.striker,
        nonStriker: crease.nonStriker,
        bowler: crease.bowler,
        batterRuns: outcome.batterRuns,
        extras: outcome.extras,
        totalRuns: outcome.totalRuns,
        wickets: outcome.wickets,
        isLegal: outcome.isLegal,
        deliveryType: outcome.deliveryType,
        commentary: null,
      },
    });

    // Score predictions if this legal delivery completes the over (6 legal balls)
    let scoredOver: { over: number; innings: number } | null = null;
    if (outcome.isLegal && newLegalBalls % 6 === 0) {
      const overBalls = await tx.ball.findMany({
        where: {
          matchId: match.id,
          cycle: match.cycle,
          innings: match.currentInnings,
          over: ballOver,
        },
        select: { totalRuns: true },
      });
      const overActualRuns = overBalls.reduce((sum, b) => sum + b.totalRuns, 0);

      const pendingPredictions = await tx.prediction.findMany({
        where: {
          matchId: match.id,
          cycle: match.cycle,
          innings: match.currentInnings,
          over: ballOver,
          status: 'pending',
        },
      });

      for (const pred of pendingPredictions) {
        const { points } = scorePredictionBucket(pred.bucket, overActualRuns);
        await tx.prediction.update({
          where: { id: pred.id },
          data: {
            points,
            actualRuns: overActualRuns,
            status: 'scored',
          },
        });
      }
      scoredOver = { over: ballOver, innings: match.currentInnings };
    }

    // Check innings transition or match completion
    let nextInnings = match.currentInnings;
    let nextOver = newCurrentOver;
    let nextBall = newCurrentBall;
    let nextRuns = newTotalRuns;
    let nextWickets = newTotalWickets;
    let nextLegal = newLegalBalls;
    let nextBatting = match.battingTeam;
    let nextBowling = match.bowlingTeam;
    let nextStatus = match.status;
    let nextTarget = match.targetRuns;
    let nextInn1Runs = match.innings1Runs;
    let nextInn1Wickets = match.innings1Wickets;
    let nextInn1Overs = match.innings1Overs;
    let completedInningsSummary: {
      matchId: string;
      cycle: number;
      innings: number;
      battingTeam: string;
      bowlingTeam: string;
      totalRuns: number;
      totalWickets: number;
      legalBalls: number;
    } | null = null;

    if (match.currentInnings === 1 && (newLegalBalls >= maxLegal || newTotalWickets >= MAX_WICKETS)) {
      // Void any pending predictions on an incomplete over if all out mid-over
      if (newLegalBalls % 6 !== 0) {
        await tx.prediction.updateMany({
          where: {
            matchId: match.id,
            cycle: match.cycle,
            innings: 1,
            over: ballOver,
            status: 'pending',
          },
          data: { status: 'void', points: 0 },
        });
      }

      completedInningsSummary = {
        matchId: match.id,
        cycle: match.cycle,
        innings: 1,
        battingTeam: match.battingTeam,
        bowlingTeam: match.bowlingTeam,
        totalRuns: newTotalRuns,
        totalWickets: newTotalWickets,
        legalBalls: newLegalBalls,
      };

      nextInn1Runs = newTotalRuns;
      nextInn1Wickets = newTotalWickets;
      nextInn1Overs = formatOvers(newLegalBalls);
      nextTarget = newTotalRuns + 1;
      nextInnings = 2;
      nextOver = 0;
      nextBall = 0;
      nextRuns = 0;
      nextWickets = 0;
      nextLegal = 0;
      nextBatting = match.bowlingTeam;
      nextBowling = match.battingTeam;
    } else if (
      match.currentInnings === 2 &&
      (newLegalBalls >= maxLegal ||
        newTotalWickets >= MAX_WICKETS ||
        (match.targetRuns !== null && newTotalRuns >= match.targetRuns))
    ) {
      if (newLegalBalls % 6 !== 0) {
        await tx.prediction.updateMany({
          where: {
            matchId: match.id,
            cycle: match.cycle,
            innings: 2,
            over: ballOver,
            status: 'pending',
          },
          data: { status: 'void', points: 0 },
        });
      }

      completedInningsSummary = {
        matchId: match.id,
        cycle: match.cycle,
        innings: 2,
        battingTeam: match.battingTeam,
        bowlingTeam: match.bowlingTeam,
        totalRuns: newTotalRuns,
        totalWickets: newTotalWickets,
        legalBalls: newLegalBalls,
      };

      nextStatus = 'completed';
    }

    await tx.match.update({
      where: { id: match.id },
      data: {
        status: nextStatus,
        currentInnings: nextInnings,
        currentOver: nextOver,
        currentBall: nextBall,
        totalRuns: nextRuns,
        totalWickets: nextWickets,
        legalBalls: nextLegal,
        battingTeam: nextBatting,
        bowlingTeam: nextBowling,
        targetRuns: nextTarget,
        innings1Runs: nextInn1Runs,
        innings1Wickets: nextInn1Wickets,
        innings1Overs: nextInn1Overs,
        lastSeq: newSeq,
      },
    });

    const ballPayload: BallBroadcastPayload = {
      type: 'ball',
      seq: createdBall.seq,
      matchId: createdBall.matchId,
      cycle: createdBall.cycle,
      innings: createdBall.innings,
      over: createdBall.over,
      ball: createdBall.ball,
      batsman: createdBall.batsman,
      nonStriker: createdBall.nonStriker,
      bowler: createdBall.bowler,
      batterRuns: createdBall.batterRuns,
      extras: createdBall.extras,
      totalRuns: createdBall.totalRuns,
      wickets: createdBall.wickets,
      isLegal: createdBall.isLegal,
      deliveryType: createdBall.deliveryType,
      commentary: null,
      matchScore: {
        totalRuns: nextRuns,
        totalWickets: nextWickets,
        legalBalls: nextLegal,
        overs: formatOvers(nextLegal),
        runRate: calculateRunRate(nextRuns, nextLegal),
        currentInnings: nextInnings,
        battingTeam: nextBatting,
        bowlingTeam: nextBowling,
        targetRuns: nextTarget,
        status: nextStatus,
      },
    };

    const outbox = await tx.outboxEvent.create({
      data: {
        matchId: match.id,
        seq: newSeq,
        eventType: 'ball',
        payload: ballPayload as unknown as Prisma.InputJsonValue,
        publishedAt: null,
      },
    });

    return {
      outboxId: outbox.id,
      ballPayload,
      scoredOver,
      completedInningsSummary,
    };
  });

  // Publish immediately after transaction commit, then mark outbox published
  wsHub.broadcast(matchId, txResult.ballPayload);
  void publishMatchBroadcast(matchId, txResult.ballPayload as unknown as Record<string, unknown>);

  await prisma.outboxEvent
    .update({
      where: { id: txResult.outboxId },
      data: { publishedAt: new Date() },
    })
    .catch((err) => {
      logger.warn('Failed to mark outbox event published', {
        outboxId: txResult.outboxId,
        error: err instanceof Error ? err.message : String(err),
      });
    });

  if (txResult.scoredOver) {
    const lbEvent = {
      type: 'leaderboard' as const,
      matchId,
      over: txResult.scoredOver.over,
      innings: txResult.scoredOver.innings,
    };
    wsHub.broadcast(matchId, lbEvent);
    void publishMatchBroadcast(matchId, lbEvent);
  }

  // Enqueue AI commentary asynchronously (non-blocking)
  enqueueBallCommentary(matchId, txResult.ballPayload.seq, {
    innings: txResult.ballPayload.innings,
    over: txResult.ballPayload.over,
    ball: txResult.ballPayload.ball,
    batsman: txResult.ballPayload.batsman,
    bowler: txResult.ballPayload.bowler,
    batterRuns: txResult.ballPayload.batterRuns,
    extras: txResult.ballPayload.extras,
    totalRuns: txResult.ballPayload.totalRuns,
    wickets: txResult.ballPayload.wickets,
    isLegal: txResult.ballPayload.isLegal,
    deliveryType: txResult.ballPayload.deliveryType,
  });

  if (txResult.completedInningsSummary) {
    enqueueInningsSummary(txResult.completedInningsSummary);
  }

  return txResult.ballPayload;
}

export async function flushPendingOutboxEvents(): Promise<number> {
  const pending = await prisma.outboxEvent.findMany({
    where: { publishedAt: null },
    orderBy: { seq: 'asc' },
    take: 100,
  });

  let flushed = 0;
  for (const ev of pending) {
    const payload = ev.payload as unknown as BallBroadcastPayload;
    wsHub.broadcast(ev.matchId, payload);
    void publishMatchBroadcast(ev.matchId, payload as unknown as Record<string, unknown>);
    await prisma.outboxEvent.update({
      where: { id: ev.id },
      data: { publishedAt: new Date() },
    });
    flushed += 1;
  }
  return flushed;
}
