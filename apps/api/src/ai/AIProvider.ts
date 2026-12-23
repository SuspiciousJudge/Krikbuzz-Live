export interface CommentaryInput {
  runs: number;
  wicket: boolean;
  extraType: string | null;
  striker: string;
  nonStriker: string;
  bowler: string;
  overNumber: number;
  ballNumber: number;
  legalDelivery: boolean;
}

export interface ModerationResult {
  allowed: boolean;
  reason?: string;
}

export interface MatchContext {
  matchId: string;
  matchName: string;
  status: string;
  currentScore: number;
  currentWickets: number;
  overs: number;
  topScorer: { name: string; runs: number } | null;
  topBowler: { name: string; wickets: number } | null;
  lastOver: { overNumber: number; runs: number; wickets: number } | null;
  lastBoundary: { striker: string; runs: number; overNumber: number } | null;
  highestScoringOver: { overNumber: number; runs: number } | null;
  recentBalls: Array<{ over: number; ball: number; runs: number; wicket: boolean; commentary: string | null }>;
}

export interface InningsSummaryContext {
  innings: number;
  totalRuns: number;
  totalWickets: number;
  overs: number;
  topScorer: { name: string; runs: number } | null;
  topBowler: { name: string; wickets: number } | null;
  highestScoringOver: { overNumber: number; runs: number } | null;
  boundaries: { fours: number; sixes: number };
}

export interface AIProvider {
  generateCommentary(input: CommentaryInput): Promise<string>;
  moderateMessage(text: string): Promise<ModerationResult>;
  answerMatchQuestion(question: string, context: MatchContext): Promise<string>;
  generateInningsSummary(context: InningsSummaryContext): Promise<string>;
}
