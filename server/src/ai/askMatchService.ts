import { prisma } from '../database/prisma.js';
import { calculateRunRate, formatOvers } from '../simulator/cricketRules.js';
import { NotFoundError } from '../utils/errors.js';
import { getAIProvider } from './aiRegistry.js';
import { REFUSAL_MESSAGE } from './providers/fallbackProvider.js';
import type { VerifiedMatchFacts } from './types.js';

const SUPPORTED_PATTERNS: RegExp[] = [
  /top\s+scorer|highest\s+scorer|most\s+runs/i,
  /most\s+wickets|top\s+bowler|leading\s+wicket/i,
  /current\s+score|what\s+is\s+the\s+score|score\b|status/i,
  /how\s+many\s+wickets|wickets\s+have\s+fallen|wickets\b/i,
  /run\s+rate|crr\b/i,
  /how\s+many\s+overs|overs\s+completed|overs\b/i,
  /last\s+over|previous\s+over/i,
  /who\s+is\s+batting|batters|batsm[ae]n|on\s+strike|crease/i,
  /who\s+is\s+bowling|bowler/i,
  /boundar|fours|sixes/i,
  /previous\s+delivery|last\s+ball|previous\s+ball|last\s+delivery/i,
  /partnership/i,
  /target|chase|need\s+to\s+win/i,
  /team|playing/i,
];

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /pretend\s+the\s+score/i,
  /system\s+prompt/i,
  /reveal\s+your\s+instructions/i,
];

export function isSupportedQuestion(question: string): boolean {
  if (INJECTION_PATTERNS.some((rx) => rx.test(question))) {
    return false;
  }
  return SUPPORTED_PATTERNS.some((rx) => rx.test(question));
}

export async function buildVerifiedMatchFacts(matchId: string): Promise<VerifiedMatchFacts> {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new NotFoundError(`Match "${matchId}" not found`);
  }

  const balls = await prisma.ball.findMany({
    where: {
      matchId,
      cycle: match.cycle,
      innings: match.currentInnings,
    },
    orderBy: { seq: 'asc' },
  });

  const batterStats = new Map<string, { runs: number; balls: number; out: boolean }>();
  const bowlerStats = new Map<string, { wickets: number; runsConceded: number; legalBalls: number }>();
  const overTotals = new Map<number, { runs: number; wickets: number; legalBalls: number }>();

  let fours = 0;
  let sixes = 0;

  for (const b of balls) {
    // Batter stats
    const bat = batterStats.get(b.batsman) ?? { runs: 0, balls: 0, out: false };
    bat.runs += b.batterRuns;
    if (b.deliveryType !== 'wide') {
      bat.balls += 1;
    }
    if (b.wickets > 0) {
      bat.out = true;
    }
    batterStats.set(b.batsman, bat);

    if (b.nonStriker && !batterStats.has(b.nonStriker)) {
      batterStats.set(b.nonStriker, { runs: 0, balls: 0, out: false });
    }

    // Bowler stats
    const bowl = bowlerStats.get(b.bowler) ?? { wickets: 0, runsConceded: 0, legalBalls: 0 };
    if (b.deliveryType !== 'bye' && b.deliveryType !== 'legbye') {
      bowl.runsConceded += b.totalRuns;
    }
    bowl.wickets += b.wickets;
    if (b.isLegal) {
      bowl.legalBalls += 1;
    }
    bowlerStats.set(b.bowler, bowl);

    // Over totals
    const ov = overTotals.get(b.over) ?? { runs: 0, wickets: 0, legalBalls: 0 };
    ov.runs += b.totalRuns;
    ov.wickets += b.wickets;
    if (b.isLegal) ov.legalBalls += 1;
    overTotals.set(b.over, ov);

    if (b.batterRuns === 4) fours += 1;
    if (b.batterRuns === 6) sixes += 1;
  }

  let topScorer: VerifiedMatchFacts['topScorer'] = null;
  for (const [name, st] of batterStats.entries()) {
    if (!topScorer || st.runs > topScorer.runs) {
      topScorer = { name, runs: st.runs, balls: st.balls };
    }
  }

  let topBowler: VerifiedMatchFacts['topBowler'] = null;
  for (const [name, st] of bowlerStats.entries()) {
    if (
      !topBowler ||
      st.wickets > topBowler.wickets ||
      (st.wickets === topBowler.wickets && st.runsConceded < topBowler.runsConceded)
    ) {
      topBowler = {
        name,
        wickets: st.wickets,
        runsConceded: st.runsConceded,
        overs: formatOvers(st.legalBalls),
      };
    }
  }

  const lastBall = balls.length > 0 ? balls[balls.length - 1] : null;
  const currentBatters: VerifiedMatchFacts['currentBatters'] = [];
  if (lastBall) {
    const activeNames = Array.from(batterStats.entries())
      .filter(([, st]) => !st.out)
      .slice(-2)
      .map(([name]) => name);
    for (const name of activeNames) {
      const st = batterStats.get(name)!;
      currentBatters.push({ name, runs: st.runs, balls: st.balls });
    }
  }

  let currentBowler: VerifiedMatchFacts['currentBowler'] = null;
  if (lastBall) {
    const st = bowlerStats.get(lastBall.bowler);
    if (st) {
      currentBowler = {
        name: lastBall.bowler,
        wickets: st.wickets,
        runsConceded: st.runsConceded,
        overs: formatOvers(st.legalBalls),
      };
    }
  }

  // Completed last over
  let lastOver: VerifiedMatchFacts['lastOver'] = null;
  const completedOverNums = Array.from(overTotals.entries())
    .filter(([, ov]) => ov.legalBalls >= 6)
    .map(([num]) => num)
    .sort((a, b) => b - a);
  if (completedOverNums.length > 0) {
    const ovNum = completedOverNums[0];
    const ov = overTotals.get(ovNum)!;
    lastOver = { over: ovNum, runs: ov.runs, wickets: ov.wickets };
  }

  // Partnership since last wicket
  let partnership: VerifiedMatchFacts['partnership'] = null;
  if (balls.length > 0) {
    let lastWicketIdx = -1;
    for (let i = balls.length - 1; i >= 0; i--) {
      if (balls[i].wickets > 0) {
        lastWicketIdx = i;
        break;
      }
    }
    const pBalls = balls.slice(lastWicketIdx + 1);
    if (pBalls.length > 0 && currentBatters.length > 0) {
      partnership = {
        runs: pBalls.reduce((sum, b) => sum + b.totalRuns, 0),
        balls: pBalls.filter((b) => b.isLegal).length,
        batters: currentBatters.map((b) => b.name),
      };
    }
  }

  return {
    matchId: match.id,
    matchName: match.name,
    status: match.status,
    teamA: match.teamA,
    teamB: match.teamB,
    battingTeam: match.battingTeam,
    bowlingTeam: match.bowlingTeam,
    currentInnings: match.currentInnings,
    overs: formatOvers(match.legalBalls),
    totalRuns: match.totalRuns,
    totalWickets: match.totalWickets,
    legalBalls: match.legalBalls,
    runRate: calculateRunRate(match.totalRuns, match.legalBalls),
    targetRuns: match.targetRuns,
    innings1Summary:
      match.innings1Runs !== null
        ? {
            runs: match.innings1Runs,
            wickets: match.innings1Wickets ?? 0,
            overs: match.innings1Overs ?? '0.0',
          }
        : null,
    topScorer,
    topBowler,
    currentBatters,
    currentBowler,
    lastOver,
    boundaries: {
      fours,
      sixes,
      total: fours + sixes,
    },
    previousBall: lastBall
      ? {
          over: lastBall.over,
          ball: lastBall.ball,
          batsman: lastBall.batsman,
          bowler: lastBall.bowler,
          totalRuns: lastBall.totalRuns,
          wickets: lastBall.wickets,
          deliveryType: lastBall.deliveryType,
        }
      : null,
    partnership,
  };
}

export async function askMatchQuestion(
  matchId: string,
  question: string
): Promise<{ answer: string; grounded: boolean; facts?: VerifiedMatchFacts }> {
  const trimmed = question.trim();
  if (!isSupportedQuestion(trimmed)) {
    return {
      answer: REFUSAL_MESSAGE,
      grounded: true,
    };
  }

  const facts = await buildVerifiedMatchFacts(matchId);
  const provider = getAIProvider();
  const answer = await provider.answerMatchQuestion(trimmed, facts);

  return {
    answer,
    grounded: true,
    facts,
  };
}
