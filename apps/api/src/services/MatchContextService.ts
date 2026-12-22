import { prisma } from '../config/prisma';
import { MatchContext } from '../ai/AIProvider';
import { calculateOvers } from '../../../../packages/shared/constants';

export async function buildMatchContext(matchId: string): Promise<MatchContext> {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) throw new Error('Match not found');

  const balls = await prisma.ball.findMany({
    where: { matchId },
    orderBy: { seq: 'asc' },
  });

  // Top scorer
  const scorerMap = new Map<string, number>();
  for (const b of balls) {
    if (b.runsBat > 0) {
      scorerMap.set(b.striker, (scorerMap.get(b.striker) || 0) + b.runsBat);
    }
  }
  const topScorer = scorerMap.size > 0
    ? Array.from(scorerMap.entries()).sort((a, b) => b[1] - a[1])[0]
    : null;

  // Top bowler (wickets)
  const bowlerMap = new Map<string, number>();
  for (const b of balls) {
    if (b.wicket && b.legalDelivery) {
      bowlerMap.set(b.bowler, (bowlerMap.get(b.bowler) || 0) + 1);
    }
  }
  const topBowler = bowlerMap.size > 0
    ? Array.from(bowlerMap.entries()).sort((a, b) => b[1] - a[1])[0]
    : null;

  // Last completed over
  const currentOverNumber = Math.floor(match.legalBallsCount / 6);
  const lastCompletedOver = currentOverNumber > 0 ? currentOverNumber - 1 : null;
  let lastOver = null;
  if (lastCompletedOver !== null) {
    const overBalls = balls.filter((b) => b.overNumber === lastCompletedOver);
    lastOver = {
      overNumber: lastCompletedOver,
      runs: overBalls.reduce((s, b) => s + b.totalRuns, 0),
      wickets: overBalls.filter((b) => b.wicket).length,
    };
  }

  // Last boundary
  const boundaries = balls.filter((b) => b.runsBat === 4 || b.runsBat === 6);
  const lastBoundary = boundaries.length > 0
    ? { striker: boundaries[boundaries.length - 1].striker, runs: boundaries[boundaries.length - 1].runsBat, overNumber: boundaries[boundaries.length - 1].overNumber }
    : null;

  // Highest scoring over
  const overRunsMap = new Map<number, number>();
  for (const b of balls) {
    overRunsMap.set(b.overNumber, (overRunsMap.get(b.overNumber) || 0) + b.totalRuns);
  }
  const highestScoringOver = overRunsMap.size > 0
    ? Array.from(overRunsMap.entries()).sort((a, b) => b[1] - a[1])[0]
    : null;

  // Recent balls
  const recentBalls = balls.slice(-10).map((b) => ({
    over: b.overNumber,
    ball: b.ballNumber,
    runs: b.totalRuns,
    wicket: b.wicket,
    commentary: b.commentary,
  }));

  return {
    matchId,
    matchName: match.name,
    status: match.status,
    currentScore: match.currentScore,
    currentWickets: match.currentWickets,
    overs: calculateOvers(match.legalBallsCount),
    topScorer: topScorer ? { name: topScorer[0], runs: topScorer[1] } : null,
    topBowler: topBowler ? { name: topBowler[0], wickets: topBowler[1] } : null,
    lastOver,
    lastBoundary,
    highestScoringOver: highestScoringOver ? { overNumber: highestScoringOver[0], runs: highestScoringOver[1] } : null,
    recentBalls,
  };
}
