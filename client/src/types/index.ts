export interface User {
  id: string;
  name: string;
  email: string;
  role: 'fan' | 'admin';
}

export interface MatchSummary {
  id: string;
  name: string;
  status: 'upcoming' | 'live' | 'innings_break' | 'completed';
  teamA: string;
  teamB: string;
  battingTeam: string;
  bowlingTeam: string;
  cycle: number;
  currentInnings: number;
  currentOver: number;
  currentBall: number;
  totalRuns: number;
  totalWickets: number;
  legalBalls: number;
  targetRuns: number | null;
  innings1Runs: number | null;
  innings1Wickets: number | null;
  innings1Overs: string | null;
  lastSeq: number;
  overs: string;
  runRate: number;
  inningsSummaries?: InningsSummaryItem[];
}

export interface InningsSummaryItem {
  id: string;
  innings: number;
  battingTeam: string;
  totalRuns: number;
  totalWickets: number;
  overs: string;
  topBatter: string;
  topBowler: string;
  highlights: string[];
  summary: string;
}

export interface BallEvent {
  seq: number;
  matchId: string;
  cycle?: number;
  innings: number;
  over: number;
  ball: number;
  batsman: string;
  nonStriker?: string | null;
  bowler: string;
  batterRuns: number;
  extras: number;
  totalRuns: number;
  wickets: number;
  isLegal: boolean;
  deliveryType: string;
  commentary: string | null;
  isAiGenerated?: boolean;
  createdAt?: string;
}

export interface BatterCard {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  isOut: boolean;
  strikeRate: number;
}

export interface BowlerCard {
  name: string;
  legalBalls: number;
  runs: number;
  wickets: number;
  overs: string;
  economy: number;
}

export interface OverSummary {
  over: number;
  runs: number;
  wickets: number;
  balls: string[];
}

export interface InningsScorecard {
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  totalRuns: number;
  totalWickets: number;
  extras: number;
  overs: string;
  runRate: number;
  batters: BatterCard[];
  bowlers: BowlerCard[];
  recentOvers: OverSummary[];
}

export interface MatchScorecard {
  matchId: string;
  cycle: number;
  currentInnings: number;
  innings1: InningsScorecard;
  innings2: InningsScorecard | null;
}

export interface PredictionItem {
  id: string;
  innings: number;
  over: number;
  bucket: '0-5' | '6-10' | '11+';
  points: number;
  status: 'pending' | 'scored' | 'void';
  actualRuns: number | null;
  createdAt: string;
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

export interface ChatMessageItem {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}

export type WsConnectionStatus = 'connecting' | 'catching_up' | 'live' | 'offline' | 'reconnecting';
