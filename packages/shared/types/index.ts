export type UserRole = 'fan' | 'admin';
export type MatchStatus = 'UPCOMING' | 'LIVE' | 'COMPLETED' | 'ABANDONED';
export type ExtraType = 'wide' | 'no_ball' | 'bye' | 'leg_bye' | null;
export type WicketType = 'bowled' | 'caught' | 'lbw' | 'run_out' | 'stumped' | 'hit_wicket' | null;
export type PredictionBucket = '0-5' | '6-10' | '11+';
export type PredictionStatus = 'pending' | 'won_exact' | 'won_adjacent' | 'lost';
export type ModerationStatus = 'allowed' | 'blocked';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
}

export interface Match {
  id: string;
  name: string;
  status: MatchStatus;
  teamA: string;
  teamB: string;
  currentInnings: number;
  currentOver: number;
  currentScore: number;
  currentWickets: number;
  createdAt: string;
  updatedAt: string;
}

export interface Ball {
  id: string;
  matchId: string;
  seq: number;
  innings: number;
  overNumber: number;
  ballNumber: number;
  battingTeam: string;
  striker: string;
  nonStriker: string;
  bowler: string;
  runsBat: number;
  runsExtras: number;
  totalRuns: number;
  extraType: ExtraType;
  wicket: boolean;
  wicketType: WicketType;
  playerOut: string | null;
  legalDelivery: boolean;
  scoreAfterRuns: number;
  wicketsAfter: number;
  ballTimestamp: string;
  commentary: string | null;
  createdAt: string;
}

export interface Prediction {
  id: string;
  userId: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  points: number;
  status: PredictionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  text: string;
  moderationStatus: ModerationStatus;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  points: number;
  exactPredictions: number;
}

export interface Scoreboard {
  matchId: string;
  innings: number;
  runs: number;
  wickets: number;
  overs: number;
  runRate: number;
  currentOverBalls: BallSummary[];
}

export interface BallSummary {
  seq: number;
  runs: number;
  wicket: boolean;
  extraType: ExtraType;
  legalDelivery: boolean;
}

// WebSocket message types
export type WSMessageType = 'ball' | 'chat' | 'scoreboard' | 'commentary' | 'prediction_result' | 'connection' | 'error';

export interface WSBallMessage {
  type: 'ball';
  seq: number;
  ball: Ball;
}

export interface WSChatMessage {
  type: 'chat';
  message: ChatMessage;
}

export interface WSScoreboardMessage {
  type: 'scoreboard';
  scoreboard: Scoreboard;
}

export interface WSCommentaryMessage {
  type: 'commentary';
  seq: number;
  commentary: string;
}

export interface WSConnectionMessage {
  type: 'connection';
  status: 'connected' | 'replaying' | 'live';
  seq?: number;
}

export type WSMessage = WSBallMessage | WSChatMessage | WSScoreboardMessage | WSCommentaryMessage | WSConnectionMessage;
