export interface BallCommentaryInput {
  innings: number;
  over: number;
  ball: number;
  batsman: string;
  bowler: string;
  batterRuns: number;
  extras: number;
  totalRuns: number;
  wickets: number;
  isLegal: boolean;
  deliveryType: string;
}

export interface ModerationResult {
  allowed: boolean;
  reason?: string;
}

export interface VerifiedMatchFacts {
  matchId: string;
  matchName: string;
  status: string;
  teamA: string;
  teamB: string;
  battingTeam: string;
  bowlingTeam: string;
  currentInnings: number;
  overs: string;
  totalRuns: number;
  totalWickets: number;
  legalBalls: number;
  runRate: number;
  targetRuns: number | null;
  innings1Summary: {
    runs: number;
    wickets: number;
    overs: string;
  } | null;
  topScorer: { name: string; runs: number; balls: number } | null;
  topBowler: { name: string; wickets: number; runsConceded: number; overs: string } | null;
  currentBatters: Array<{ name: string; runs: number; balls: number }>;
  currentBowler: { name: string; wickets: number; runsConceded: number; overs: string } | null;
  lastOver: { over: number; runs: number; wickets: number } | null;
  boundaries: { fours: number; sixes: number; total: number };
  previousBall: {
    over: number;
    ball: number;
    batsman: string;
    bowler: string;
    totalRuns: number;
    wickets: number;
    deliveryType: string;
  } | null;
  partnership: { runs: number; balls: number; batters: string[] } | null;
}

export interface InningsSummaryInput {
  battingTeam: string;
  bowlingTeam: string;
  totalRuns: number;
  totalWickets: number;
  overs: string;
  topBatter: string;
  topBatterRuns: number;
  topBowler: string;
  topBowlerWickets: number;
  fours: number;
  sixes: number;
}

export interface AIProvider {
  readonly name: string;
  isConfigured(): boolean;
  generateCommentary(ball: BallCommentaryInput): Promise<string>;
  moderateChat(text: string): Promise<ModerationResult>;
  answerMatchQuestion(question: string, facts: VerifiedMatchFacts): Promise<string>;
  generateInningsSummary(input: InningsSummaryInput): Promise<{
    highlights: string[];
    summary: string;
  }>;
}
