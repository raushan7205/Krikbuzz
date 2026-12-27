import type {
  AIProvider,
  BallCommentaryInput,
  InningsSummaryInput,
  ModerationResult,
  VerifiedMatchFacts,
} from '../types.js';

const BLOCKED_TERMS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'cunt',
  'dick',
  'slut',
  'whore',
  'nigger',
  'faggot',
  'retard',
  'kill yourself',
  'kys',
  'bomb threat',
  'rape',
];

export const REFUSAL_MESSAGE = "I don't have enough verified match data to answer that question.";

export class FallbackAIProvider implements AIProvider {
  public readonly name = 'deterministic-fallback';

  isConfigured(): boolean {
    return true;
  }

  async generateCommentary(ball: BallCommentaryInput): Promise<string> {
    if (ball.wickets > 0) {
      return `${ball.bowler} strikes! ${ball.batsman} has to depart — big breakthrough.`;
    }
    if (ball.deliveryType === 'wide') {
      return `Drifting down the leg side, called wide by the umpire. ${ball.extras} extra added.`;
    }
    if (ball.deliveryType === 'noball') {
      return ball.batterRuns > 0
        ? `No-ball from ${ball.bowler}, and ${ball.batsman} punishes it for ${ball.batterRuns} more!`
        : `Overstepping by ${ball.bowler}! Free hit coming up after the no-ball.`;
    }
    if (ball.deliveryType === 'bye') {
      return `Missed by ${ball.batsman} and the keeper, sneaking ${ball.extras} bye${ball.extras > 1 ? 's' : ''}.`;
    }
    if (ball.deliveryType === 'legbye') {
      return `Off the pads from ${ball.bowler}, they scamper through for ${ball.extras} leg bye${ball.extras > 1 ? 's' : ''}.`;
    }
    if (ball.batterRuns === 6) {
      return `Maximum! ${ball.batsman} launches ${ball.bowler} high and handsome over the ropes for six!`;
    }
    if (ball.batterRuns === 4) {
      return `Crisp timing from ${ball.batsman}, piercing the infield off ${ball.bowler} for four!`;
    }
    if (ball.batterRuns === 3) {
      return `Placed into the deep gap by ${ball.batsman}, excellent running brings three runs.`;
    }
    if (ball.batterRuns === 2) {
      return `Tucked away neatly by ${ball.batsman} for a comfortable couple of runs.`;
    }
    if (ball.batterRuns === 1) {
      return `A sharp single taken by ${ball.batsman} off ${ball.bowler} to rotate the strike.`;
    }
    return `Tight line from ${ball.bowler}, defended solidly by ${ball.batsman} for a dot ball.`;
  }

  async moderateChat(text: string): Promise<ModerationResult> {
    const normalized = text.toLowerCase().replace(/[\s_.*-]+/g, ' ');
    for (const term of BLOCKED_TERMS) {
      const regex = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (regex.test(normalized) || (term.includes(' ') && normalized.includes(term))) {
        return {
          allowed: false,
          reason: 'Message blocked due to abusive or inappropriate language.',
        };
      }
    }

    // Excessive repeated characters spam check (e.g. 15+ identical chars)
    if (/(.)\1{14,}/.test(text)) {
      return {
        allowed: false,
        reason: 'Message blocked as repetitive spam.',
      };
    }

    return { allowed: true };
  }

  async answerMatchQuestion(question: string, facts: VerifiedMatchFacts): Promise<string> {
    const q = question.toLowerCase();

    if (facts.legalBalls === 0 && !facts.previousBall) {
      if (q.includes('score') || q.includes('team') || q.includes('status')) {
        return `${facts.battingTeam} are ${facts.totalRuns}/${facts.totalWickets} in ${facts.overs} overs against ${facts.bowlingTeam}.`;
      }
      return REFUSAL_MESSAGE;
    }

    if (q.includes('top scorer') || q.includes('highest scorer') || q.includes('most runs')) {
      if (!facts.topScorer) return REFUSAL_MESSAGE;
      return `${facts.topScorer.name} is currently the top scorer with ${facts.topScorer.runs} runs off ${facts.topScorer.balls} balls.`;
    }

    if (q.includes('most wickets') || q.includes('top bowler') || q.includes('leading wicket')) {
      if (!facts.topBowler) return REFUSAL_MESSAGE;
      return `${facts.topBowler.name} leads the bowling with ${facts.topBowler.wickets} wicket${facts.topBowler.wickets === 1 ? '' : 's'} for ${facts.topBowler.runsConceded} runs in ${facts.topBowler.overs} overs.`;
    }

    if (q.includes('run rate') || q.includes('crr')) {
      return `The current run rate is ${facts.runRate.toFixed(2)} runs per over (${facts.totalRuns} runs in ${facts.overs} overs).`;
    }

    if (q.includes('last over') || q.includes('previous over')) {
      if (!facts.lastOver) return REFUSAL_MESSAGE;
      return `Over ${facts.lastOver.over + 1} (${facts.lastOver.over}.x) produced ${facts.lastOver.runs} runs and ${facts.lastOver.wickets} wicket${facts.lastOver.wickets === 1 ? '' : 's'}.`;
    }

    if (q.includes('previous delivery') || q.includes('last ball') || q.includes('previous ball')) {
      if (!facts.previousBall) return REFUSAL_MESSAGE;
      const b = facts.previousBall;
      const wicketText = b.wickets > 0 ? ' with a wicket' : '';
      return `On ${b.over}.${b.ball}, ${b.bowler} bowled to ${b.batsman}: ${b.totalRuns} run${b.totalRuns === 1 ? '' : 's'} (${b.deliveryType})${wicketText}.`;
    }

    if (q.includes('boundar') || q.includes('four') || q.includes('six')) {
      return `${facts.boundaries.total} boundaries have been hit so far (${facts.boundaries.fours} fours and ${facts.boundaries.sixes} sixes).`;
    }

    if (q.includes('partnership')) {
      if (!facts.partnership) return REFUSAL_MESSAGE;
      return `The current partnership between ${facts.partnership.batters.join(' and ')} is ${facts.partnership.runs} runs off ${facts.partnership.balls} legal balls.`;
    }

    if (q.includes('who is batting') || q.includes('batters') || q.includes('batsman') || q.includes('crease')) {
      if (facts.currentBatters.length === 0) return REFUSAL_MESSAGE;
      const summary = facts.currentBatters.map((b) => `${b.name} (${b.runs}* off ${b.balls})`).join(' and ');
      return `Currently batting for ${facts.battingTeam}: ${summary}.`;
    }

    if (q.includes('who is bowling') || q.includes('bowler')) {
      if (!facts.currentBowler) return REFUSAL_MESSAGE;
      return `${facts.currentBowler.name} is currently bowling (${facts.currentBowler.wickets}/${facts.currentBowler.runsConceded} in ${facts.currentBowler.overs} overs).`;
    }

    if (q.includes('how many overs') || q.includes('overs completed')) {
      const completed = Math.floor(facts.legalBalls / 6);
      return `${completed} full overs have been completed; the current innings stands at ${facts.overs} overs.`;
    }

    if (q.includes('wicket')) {
      return `${facts.totalWickets} wicket${facts.totalWickets === 1 ? '' : 's'} have fallen in innings ${facts.currentInnings}.`;
    }

    if (q.includes('target') || q.includes('chase') || q.includes('need')) {
      if (facts.targetRuns === null) {
        return `This is the first innings (${facts.battingTeam}: ${facts.totalRuns}/${facts.totalWickets} in ${facts.overs} overs); no target is set yet.`;
      }
      const needed = Math.max(0, facts.targetRuns - facts.totalRuns);
      return `${facts.battingTeam} need ${needed} more run${needed === 1 ? '' : 's'} to reach the target of ${facts.targetRuns}.`;
    }

    if (q.includes('score') || q.includes('status') || q.includes('match')) {
      return `${facts.battingTeam} are ${facts.totalRuns}/${facts.totalWickets} in ${facts.overs} overs (Innings ${facts.currentInnings}, RR ${facts.runRate.toFixed(2)}).`;
    }

    return REFUSAL_MESSAGE;
  }

  async generateInningsSummary(input: InningsSummaryInput): Promise<{
    highlights: string[];
    summary: string;
  }> {
    return {
      highlights: [
        `${input.battingTeam} finished on ${input.totalRuns}/${input.totalWickets} in ${input.overs} overs.`,
        `Top batting effort by ${input.topBatter} with ${input.topBatterRuns} runs.`,
        `${input.topBowler} led ${input.bowlingTeam}'s attack with ${input.topBowlerWickets} wicket${input.topBowlerWickets === 1 ? '' : 's'}.`,
      ],
      summary: `${input.battingTeam} posted ${input.totalRuns}/${input.totalWickets} (${input.overs} overs) featuring ${input.fours} fours and ${input.sixes} sixes, led by ${input.topBatter} (${input.topBatterRuns}).`,
    };
  }
}
