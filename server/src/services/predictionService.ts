import { prisma } from '../database/prisma.js';
import { MAX_OVERS_PER_INNINGS } from '../simulator/cricketRules.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';

export const VALID_BUCKETS = ['0-5', '6-10', '11+'] as const;
export type PredictionBucket = (typeof VALID_BUCKETS)[number];

export async function submitPrediction(input: {
  userId: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
}) {
  if (!VALID_BUCKETS.includes(input.bucket)) {
    throw new BadRequestError(`Invalid bucket. Must be one of: ${VALID_BUCKETS.join(', ')}`);
  }
  if (input.innings < 1 || input.innings > 2) {
    throw new BadRequestError('Innings must be 1 or 2');
  }
  if (input.over < 0 || input.over >= MAX_OVERS_PER_INNINGS) {
    throw new BadRequestError(`Over must be between 0 and ${MAX_OVERS_PER_INNINGS - 1}`);
  }

  return prisma.$transaction(async (tx) => {
    // Lock match row so prediction cannot race with first delivery of the target over
    await tx.$queryRaw`SELECT id FROM "Match" WHERE id = ${input.matchId} FOR UPDATE`;

    const match = await tx.match.findUnique({ where: { id: input.matchId } });
    if (!match) {
      throw new NotFoundError(`Match "${input.matchId}" not found`);
    }
    if (match.status === 'completed') {
      throw new BadRequestError('Cannot submit predictions for a completed match');
    }

    if (input.innings < match.currentInnings) {
      throw new ConflictError('That innings has already finished');
    }

    if (input.innings === match.currentInnings) {
      if (input.over < match.currentOver) {
        throw new ConflictError('That over has already been bowled');
      }
      if (input.over === match.currentOver) {
        // Check if ANY delivery (legal or illegal) has already occurred in this over
        const startedBall = await tx.ball.findFirst({
          where: {
            matchId: match.id,
            cycle: match.cycle,
            innings: input.innings,
            over: input.over,
          },
          select: { id: true },
        });
        if (startedBall || match.currentBall > 0) {
          throw new ConflictError('Over has already started; predictions are locked');
        }
      }
    }

    const duplicate = await tx.prediction.findUnique({
      where: {
        userId_matchId_cycle_innings_over: {
          userId: input.userId,
          matchId: match.id,
          cycle: match.cycle,
          innings: input.innings,
          over: input.over,
        },
      },
    });

    if (duplicate) {
      throw new ConflictError('You have already predicted for this over');
    }

    return tx.prediction.create({
      data: {
        userId: input.userId,
        matchId: match.id,
        cycle: match.cycle,
        innings: input.innings,
        over: input.over,
        bucket: input.bucket,
        points: 0,
        status: 'pending',
      },
    });
  });
}

export async function getUserPredictions(userId: string, matchId: string) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true, cycle: true },
  });
  if (!match) {
    throw new NotFoundError(`Match "${matchId}" not found`);
  }

  return prisma.prediction.findMany({
    where: {
      userId,
      matchId,
      cycle: match.cycle,
    },
    orderBy: [{ innings: 'desc' }, { over: 'desc' }],
  });
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
  accuracy: number;
}

export async function getMatchLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true, cycle: true },
  });
  if (!match) {
    throw new NotFoundError(`Match "${matchId}" not found`);
  }

  const predictions = await prisma.prediction.findMany({
    where: {
      matchId,
      cycle: match.cycle,
    },
    include: {
      user: {
        select: { id: true, name: true },
      },
    },
  });

  const byUser = new Map<
    string,
    {
      userId: string;
      name: string;
      totalPoints: number;
      correctPredictions: number;
      totalPredictions: number;
    }
  >();

  for (const p of predictions) {
    const entry = byUser.get(p.userId) ?? {
      userId: p.userId,
      name: p.user.name,
      totalPoints: 0,
      correctPredictions: 0,
      totalPredictions: 0,
    };
    entry.totalPoints += p.points;
    entry.totalPredictions += 1;
    if (p.status === 'scored' && p.points === 10) {
      entry.correctPredictions += 1;
    }
    byUser.set(p.userId, entry);
  }

  const sorted = Array.from(byUser.values()).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.correctPredictions !== a.correctPredictions) {
      return b.correctPredictions - a.correctPredictions;
    }
    return a.name.localeCompare(b.name);
  });

  return sorted.map((entry, idx) => ({
    rank: idx + 1,
    userId: entry.userId,
    name: entry.name,
    totalPoints: entry.totalPoints,
    correctPredictions: entry.correctPredictions,
    totalPredictions: entry.totalPredictions,
    accuracy:
      entry.totalPredictions > 0
        ? Math.round((entry.correctPredictions / entry.totalPredictions) * 100)
        : 0,
  }));
}
