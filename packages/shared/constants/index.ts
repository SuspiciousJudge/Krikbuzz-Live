export const DEMO_MATCH_ID = 'demo';
export const BALLS_PER_OVER = 6;
export const SIMULATOR_INTERVAL_MS = 3000;
export const CHAT_RATE_LIMIT_COUNT = 5;
export const CHAT_RATE_LIMIT_WINDOW_MS = 10000;

export const PREDICTION_BUCKETS = ['0-5', '6-10', '11+'] as const;
export const PREDICTION_POINTS_EXACT = 10;
export const PREDICTION_POINTS_ADJACENT = 3;
export const PREDICTION_POINTS_WRONG = 0;

export const WS_CHANNEL_PREFIX = 'match:';
export const SIMULATOR_LOCK_KEY = 'simulator:leader';
export const SIMULATOR_LOCK_TTL_MS = 10000;

export function getBucket(runs: number): '0-5' | '6-10' | '11+' {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function getAdjacentBuckets(bucket: string): string[] {
  if (bucket === '0-5') return ['6-10'];
  if (bucket === '6-10') return ['0-5', '11+'];
  if (bucket === '11+') return ['6-10'];
  return [];
}

export function calculatePoints(predicted: string, actual: string): number {
  if (predicted === actual) return PREDICTION_POINTS_EXACT;
  if (getAdjacentBuckets(predicted).includes(actual)) return PREDICTION_POINTS_ADJACENT;
  return PREDICTION_POINTS_WRONG;
}

export function calculateRunRate(runs: number, legalBalls: number): number {
  if (legalBalls === 0) return 0;
  return Math.round((runs / legalBalls) * 6 * 100) / 100;
}

export function calculateOvers(legalBalls: number): number {
  const overs = Math.floor(legalBalls / 6);
  const balls = legalBalls % 6;
  return parseFloat(`${overs}.${balls}`);
}
