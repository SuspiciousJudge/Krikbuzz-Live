import { prisma } from '../config/prisma';
import { persistAndBroadcastBall, GeneratedBall } from '../services/BallService';
import { getRedis, isRedisAvailable } from '../config/redis';
import { SIMULATOR_INTERVAL_MS, SIMULATOR_LOCK_KEY, SIMULATOR_LOCK_TTL_MS, DEMO_MATCH_ID } from '../../../../packages/shared/constants';

// Weighted outcomes for cricket simulation
const OUTCOMES = [
  { runs: 0, weight: 30, legalDelivery: true },
  { runs: 1, weight: 30, legalDelivery: true },
  { runs: 2, weight: 15, legalDelivery: true },
  { runs: 3, weight: 3, legalDelivery: true },
  { runs: 4, weight: 15, legalDelivery: true },
  { runs: 6, weight: 5, legalDelivery: true },
  { runs: 0, isWicket: true, weight: 2, legalDelivery: true },
  { runs: 1, extraType: 'wide', weight: 4, legalDelivery: false },
  { runs: 1, extraType: 'no_ball', weight: 2, legalDelivery: false },
  { runs: 1, extraType: 'bye', weight: 1, legalDelivery: false },
  { runs: 1, extraType: 'leg_bye', weight: 1, legalDelivery: false },
];

const TOTAL_WEIGHT = OUTCOMES.reduce((s, o) => s + o.weight, 0);

const BATTERS = ['Demo Batter A', 'Demo Batter B', 'Demo Batter C', 'Demo Batter D', 'Demo Batter E'];
const BOWLERS = ['Demo Bowler X', 'Demo Bowler Y', 'Demo Bowler Z'];

interface MatchState {
  innings: number;
  legalBalls: number;
  score: number;
  wickets: number;
  currentBatterIdx: number;
  nonStrikerIdx: number;
  currentBowlerIdx: number;
}

class SimulatorService {
  private timer: ReturnType<typeof setInterval> | null = null;
  private matchStates = new Map<string, MatchState>();

  async generateBall(matchId: string): Promise<GeneratedBall> {
    const match = await prisma.match.findUnique({ where: { id: matchId } });
    if (!match) throw new Error('Match not found');

    let state = this.matchStates.get(matchId);
    if (!state) {
      state = {
        innings: match.currentInnings,
        legalBalls: match.legalBallsCount,
        score: match.currentScore,
        wickets: match.currentWickets,
        currentBatterIdx: 0,
        nonStrikerIdx: 1,
        currentBowlerIdx: 0,
      };
      this.matchStates.set(matchId, state);
    }

    // Pick outcome
    const outcome = this.pickOutcome();
    const legalDelivery = outcome.legalDelivery;

    const overNumber = Math.floor(state.legalBalls / 6);
    // Ball number within over (count ALL balls for sequence, but use legal for over progression)
    const legalBallsInCurrentOver = state.legalBalls % 6;
    const ballNumber = legalDelivery ? legalBallsInCurrentOver + 1 : legalBallsInCurrentOver + 1;

    const ballData: GeneratedBall = {
      overNumber,
      ballNumber,
      battingTeam: match.teamA,
      striker: BATTERS[state.currentBatterIdx % BATTERS.length],
      nonStriker: BATTERS[state.nonStrikerIdx % BATTERS.length],
      bowler: BOWLERS[state.currentBowlerIdx % BOWLERS.length],
      runsBat: outcome.isWicket ? 0 : (outcome.extraType ? 0 : outcome.runs),
      runsExtras: outcome.extraType ? outcome.runs : 0,
      totalRuns: outcome.runs,
      extraType: outcome.extraType || null,
      wicket: outcome.isWicket || false,
      wicketType: outcome.isWicket ? 'bowled' : null,
      playerOut: outcome.isWicket ? BATTERS[state.currentBatterIdx % BATTERS.length] : null,
      legalDelivery,
    };

    // Update state
    if (legalDelivery) {
      state.legalBalls++;

      // Rotate strike after odd runs
      if (ballData.runsBat % 2 === 1) {
        const temp = state.currentBatterIdx;
        state.currentBatterIdx = state.nonStrikerIdx;
        state.nonStrikerIdx = temp;
      }

      // End of over: rotate strike and change bowler
      if (state.legalBalls % 6 === 0) {
        const temp = state.currentBatterIdx;
        state.currentBatterIdx = state.nonStrikerIdx;
        state.nonStrikerIdx = temp;
        state.currentBowlerIdx = (state.currentBowlerIdx + 1) % BOWLERS.length;
      }
    }

    state.score += ballData.totalRuns;
    if (ballData.wicket) {
      state.wickets++;
      state.currentBatterIdx = (state.wickets + 2) % BATTERS.length;
    }

    await persistAndBroadcastBall(matchId, ballData);
    return ballData;
  }

  private pickOutcome() {
    let rand = Math.random() * TOTAL_WEIGHT;
    for (const outcome of OUTCOMES) {
      rand -= outcome.weight;
      if (rand <= 0) return outcome;
    }
    return OUTCOMES[0];
  }

  startAutoSimulator(matchId: string): void {
    if (this.timer) return;

    console.log(`[Simulator] Starting auto-simulator for matchId=${matchId}`);
    this.timer = setInterval(async () => {
      const hasLock = await this.acquireLock(matchId);
      if (!hasLock) return;

      try {
        await this.generateBall(matchId);
      } catch (err) {
        console.error('[Simulator] Ball generation error:', err instanceof Error ? err.message : err);
      }
    }, SIMULATOR_INTERVAL_MS);
  }

  stopAutoSimulator(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async acquireLock(matchId: string): Promise<boolean> {
    if (!isRedisAvailable()) return true; // Single instance: always run

    const redis = getRedis();
    if (!redis) return true;

    const key = `${SIMULATOR_LOCK_KEY}:${matchId}`;
    const result = await redis.set(key, process.pid.toString(), 'PX', SIMULATOR_LOCK_TTL_MS, 'NX');
    if (result === 'OK') return true;

    // Extend lock if we own it
    const owner = await redis.get(key);
    if (owner === process.pid.toString()) {
      await redis.pexpire(key, SIMULATOR_LOCK_TTL_MS);
      return true;
    }
    return false;
  }
}

let simulatorService: SimulatorService | null = null;

export function getSimulatorService(): SimulatorService {
  if (!simulatorService) simulatorService = new SimulatorService();
  return simulatorService;
}

export async function startDemoSimulator(): Promise<void> {
  // Ensure demo match exists
  await prisma.match.upsert({
    where: { id: DEMO_MATCH_ID },
    update: { status: 'LIVE' },
    create: {
      id: DEMO_MATCH_ID,
      name: 'India vs Australia',
      status: 'LIVE',
      teamA: 'India',
      teamB: 'Australia',
      currentInnings: 1,
    },
  });

  const sim = getSimulatorService();
  sim.startAutoSimulator(DEMO_MATCH_ID);
}
