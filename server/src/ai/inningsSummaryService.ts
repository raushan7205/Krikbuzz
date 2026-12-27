import { prisma } from '../database/prisma.js';
import { formatOvers } from '../simulator/cricketRules.js';
import { publishMatchBroadcast } from '../services/redisService.js';
import { logger } from '../utils/logger.js';
import { wsHub } from '../websocket/wsHub.js';
import { getAIProvider } from './aiRegistry.js';

export function enqueueInningsSummary(params: {
  matchId: string;
  cycle: number;
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  totalRuns: number;
  totalWickets: number;
  legalBalls: number;
}): void {
  setImmediate(() => {
    void createInningsSummary(params);
  });
}

export async function createInningsSummary(params: {
  matchId: string;
  cycle: number;
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  totalRuns: number;
  totalWickets: number;
  legalBalls: number;
}) {
  try {
    const balls = await prisma.ball.findMany({
      where: {
        matchId: params.matchId,
        cycle: params.cycle,
        innings: params.innings,
      },
    });

    const batterRuns = new Map<string, number>();
    const bowlerWickets = new Map<string, number>();
    let fours = 0;
    let sixes = 0;

    for (const b of balls) {
      batterRuns.set(b.batsman, (batterRuns.get(b.batsman) ?? 0) + b.batterRuns);
      bowlerWickets.set(b.bowler, (bowlerWickets.get(b.bowler) ?? 0) + b.wickets);
      if (b.batterRuns === 4) fours += 1;
      if (b.batterRuns === 6) sixes += 1;
    }

    let topBatter = 'N/A';
    let topBatterRuns = 0;
    for (const [name, runs] of batterRuns.entries()) {
      if (runs >= topBatterRuns) {
        topBatter = name;
        topBatterRuns = runs;
      }
    }

    let topBowler = 'N/A';
    let topBowlerWickets = 0;
    for (const [name, wkts] of bowlerWickets.entries()) {
      if (wkts >= topBowlerWickets) {
        topBowler = name;
        topBowlerWickets = wkts;
      }
    }

    const overs = formatOvers(params.legalBalls);
    const aiResult = await getAIProvider().generateInningsSummary({
      battingTeam: params.battingTeam,
      bowlingTeam: params.bowlingTeam,
      totalRuns: params.totalRuns,
      totalWickets: params.totalWickets,
      overs,
      topBatter,
      topBatterRuns,
      topBowler,
      topBowlerWickets,
      fours,
      sixes,
    });

    const saved = await prisma.inningsSummary.upsert({
      where: {
        matchId_cycle_innings: {
          matchId: params.matchId,
          cycle: params.cycle,
          innings: params.innings,
        },
      },
      update: {
        topBatter: `${topBatter} (${topBatterRuns})`,
        topBowler: `${topBowler} (${topBowlerWickets} wkts)`,
        highlights: aiResult.highlights,
        summary: aiResult.summary,
      },
      create: {
        matchId: params.matchId,
        cycle: params.cycle,
        innings: params.innings,
        battingTeam: params.battingTeam,
        totalRuns: params.totalRuns,
        totalWickets: params.totalWickets,
        overs,
        topBatter: `${topBatter} (${topBatterRuns})`,
        topBowler: `${topBowler} (${topBowlerWickets} wkts)`,
        highlights: aiResult.highlights,
        summary: aiResult.summary,
      },
    });

    const event = {
      type: 'innings_summary' as const,
      matchId: params.matchId,
      innings: params.innings,
      summary: saved,
    };
    wsHub.broadcast(params.matchId, event);
    void publishMatchBroadcast(params.matchId, event);

    return saved;
  } catch (err) {
    logger.warn('Failed to create innings summary', {
      matchId: params.matchId,
      innings: params.innings,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}
