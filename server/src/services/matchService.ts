import { prisma } from '../database/prisma.js';
import { calculateRunRate, formatOvers } from '../simulator/cricketRules.js';
import { NotFoundError } from '../utils/errors.js';

export async function listMatches() {
  const matches = await prisma.match.findMany({
    orderBy: { createdAt: 'asc' },
  });

  return matches.map((m) => ({
    ...m,
    overs: formatOvers(m.legalBalls),
    runRate: calculateRunRate(m.totalRuns, m.legalBalls),
  }));
}

export async function getMatchById(matchId: string) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new NotFoundError(`Match "${matchId}" not found`);
  }

  const summaries = await prisma.inningsSummary.findMany({
    where: { matchId, cycle: match.cycle },
    orderBy: { innings: 'asc' },
  });

  return {
    ...match,
    overs: formatOvers(match.legalBalls),
    runRate: calculateRunRate(match.totalRuns, match.legalBalls),
    inningsSummaries: summaries,
  };
}

export async function getBallsSince(matchId: string, since: number) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });
  if (!match) {
    throw new NotFoundError(`Match "${matchId}" not found`);
  }

  return prisma.ball.findMany({
    where: {
      matchId,
      seq: { gt: since },
    },
    orderBy: { seq: 'asc' },
  });
}

export async function getMatchScorecard(matchId: string) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new NotFoundError(`Match "${matchId}" not found`);
  }

  const balls = await prisma.ball.findMany({
    where: { matchId, cycle: match.cycle },
    orderBy: { seq: 'asc' },
  });

  const buildInningsCard = (inningsNum: number) => {
    const innBalls = balls.filter((b) => b.innings === inningsNum);
    const batters = new Map<
      string,
      { name: string; runs: number; balls: number; fours: number; sixes: number; isOut: boolean }
    >();
    const bowlers = new Map<
      string,
      { name: string; legalBalls: number; runs: number; wickets: number }
    >();
    const recentOversMap = new Map<number, { over: number; runs: number; wickets: number; balls: string[] }>();

    let totalRuns = 0;
    let totalWickets = 0;
    let legalBalls = 0;
    let extras = 0;

    for (const b of innBalls) {
      totalRuns += b.totalRuns;
      totalWickets += b.wickets;
      extras += b.extras;
      if (b.isLegal) legalBalls += 1;

      const bat = batters.get(b.batsman) ?? {
        name: b.batsman,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        isOut: false,
      };
      bat.runs += b.batterRuns;
      if (b.deliveryType !== 'wide') bat.balls += 1;
      if (b.batterRuns === 4) bat.fours += 1;
      if (b.batterRuns === 6) bat.sixes += 1;
      if (b.wickets > 0) bat.isOut = true;
      batters.set(b.batsman, bat);

      if (b.nonStriker && !batters.has(b.nonStriker)) {
        batters.set(b.nonStriker, {
          name: b.nonStriker,
          runs: 0,
          balls: 0,
          fours: 0,
          sixes: 0,
          isOut: false,
        });
      }

      const bowl = bowlers.get(b.bowler) ?? {
        name: b.bowler,
        legalBalls: 0,
        runs: 0,
        wickets: 0,
      };
      if (b.isLegal) bowl.legalBalls += 1;
      if (b.deliveryType !== 'bye' && b.deliveryType !== 'legbye') {
        bowl.runs += b.totalRuns;
      }
      bowl.wickets += b.wickets;
      bowlers.set(b.bowler, bowl);

      const ov = recentOversMap.get(b.over) ?? {
        over: b.over,
        runs: 0,
        wickets: 0,
        balls: [],
      };
      ov.runs += b.totalRuns;
      ov.wickets += b.wickets;
      const label =
        b.wickets > 0
          ? 'W'
          : b.deliveryType === 'wide'
            ? `${b.extras}Wd`
            : b.deliveryType === 'noball'
              ? `${b.totalRuns}Nb`
              : b.deliveryType === 'bye'
                ? `${b.extras}B`
                : b.deliveryType === 'legbye'
                  ? `${b.extras}Lb`
                  : String(b.batterRuns);
      ov.balls.push(label);
      recentOversMap.set(b.over, ov);
    }

    return {
      innings: inningsNum,
      battingTeam: inningsNum === 1 ? match.teamA : match.teamB,
      bowlingTeam: inningsNum === 1 ? match.teamB : match.teamA,
      totalRuns,
      totalWickets,
      extras,
      overs: formatOvers(legalBalls),
      runRate: calculateRunRate(totalRuns, legalBalls),
      batters: Array.from(batters.values()).map((b) => ({
        ...b,
        strikeRate: b.balls > 0 ? Number(((b.runs / b.balls) * 100).toFixed(1)) : 0,
      })),
      bowlers: Array.from(bowlers.values()).map((bw) => ({
        ...bw,
        overs: formatOvers(bw.legalBalls),
        economy: bw.legalBalls > 0 ? Number(((bw.runs / bw.legalBalls) * 6).toFixed(2)) : 0,
      })),
      recentOvers: Array.from(recentOversMap.values()).sort((a, b) => b.over - a.over),
    };
  };

  return {
    matchId: match.id,
    cycle: match.cycle,
    currentInnings: match.currentInnings,
    innings1: buildInningsCard(1),
    innings2: match.currentInnings === 2 || balls.some((b) => b.innings === 2) ? buildInningsCard(2) : null,
  };
}
