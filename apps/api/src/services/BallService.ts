import { PrismaClient } from '@prisma/client';
import { prisma } from '../config/prisma';
import { getWsHub } from '../websocket/WsHub';
import { getAIProvider } from '../ai/AIProviderFactory';
import { getBucket, calculatePoints } from '../../../../packages/shared/constants';

export interface GeneratedBall {
  overNumber: number;
  ballNumber: number;
  battingTeam: string;
  striker: string;
  nonStriker: string;
  bowler: string;
  runsBat: number;
  runsExtras: number;
  totalRuns: number;
  extraType: string | null;
  wicket: boolean;
  wicketType: string | null;
  playerOut: string | null;
  legalDelivery: boolean;
}

export async function persistAndBroadcastBall(matchId: string, ballData: GeneratedBall): Promise<void> {
  // Atomic transaction: get next seq, insert ball, update match scoreboard
  type TxClient = Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>;
  const result = await prisma.$transaction(async (tx: TxClient) => {
    // Lock the match row to serialize concurrent ball insertions per match.
    // Without this, two concurrent transactions can both read the same MAX(seq)
    // and both attempt seq+1, causing a unique constraint violation.
    await tx.$executeRaw`SELECT id FROM "Match" WHERE id = ${matchId} FOR UPDATE`;

    const match = await tx.match.findUnique({ where: { id: matchId } });
    if (!match) throw new Error('Match not found');

    // Safe seq assignment: match row is locked so no concurrent transaction
    // can read the same lastBall.seq before this one commits.
    const lastBall = await tx.ball.findFirst({
      where: { matchId },
      orderBy: { seq: 'desc' },
    });
    const seq = (lastBall?.seq || 0) + 1;

    const newLegalBalls = match.legalBallsCount + (ballData.legalDelivery ? 1 : 0);
    const newScore = match.currentScore + ballData.totalRuns;
    const newWickets = match.currentWickets + (ballData.wicket ? 1 : 0);

    const overNumber = ballData.overNumber;
    const ballNumber = ballData.ballNumber;

    const ball = await tx.ball.create({
      data: {
        matchId,
        seq,
        innings: match.currentInnings,
        overNumber,
        ballNumber,
        battingTeam: ballData.battingTeam,
        striker: ballData.striker,
        nonStriker: ballData.nonStriker,
        bowler: ballData.bowler,
        runsBat: ballData.runsBat,
        runsExtras: ballData.runsExtras,
        totalRuns: ballData.totalRuns,
        extraType: ballData.extraType,
        wicket: ballData.wicket,
        wicketType: ballData.wicketType,
        playerOut: ballData.playerOut,
        legalDelivery: ballData.legalDelivery,
        scoreAfterRuns: newScore,
        wicketsAfter: newWickets,
        ballTimestamp: new Date(),
      },
    });

    const updatedMatch = await tx.match.update({
      where: { id: matchId },
      data: {
        currentScore: newScore,
        currentWickets: newWickets,
        legalBallsCount: newLegalBalls,
      },
    });

    return { ball, match: updatedMatch, seq, newLegalBalls };
  });

  const { ball, match, seq, newLegalBalls } = result;

  // Broadcast immediately (BEFORE AI commentary)
  const hub = getWsHub();
  const ballMsg = { type: 'ball' as const, seq, ball };
  hub.broadcast(matchId, ballMsg);

  console.log(`[Ball] seq=${seq} matchId=${matchId} runs=${ball.totalRuns} wicket=${ball.wicket} clients=${hub.getClientCount(matchId)}`);

  // Check if over completed and score predictions
  const isOverComplete = ballData.legalDelivery && newLegalBalls % 6 === 0 && newLegalBalls > 0;
  if (isOverComplete) {
    const completedOverNumber = ballData.overNumber;
    setImmediate(() => scorePredictionsForOver(matchId, match.currentInnings, completedOverNumber));
  }

  // Generate AI commentary asynchronously (MUST NOT block broadcast)
  setImmediate(async () => {
    try {
      const ai = getAIProvider();
      const commentary = await ai.generateCommentary({
        runs: ball.runsBat,
        wicket: ball.wicket,
        extraType: ball.extraType,
        striker: ball.striker,
        nonStriker: ball.nonStriker,
        bowler: ball.bowler,
        overNumber: ball.overNumber,
        ballNumber: ball.ballNumber,
        legalDelivery: ball.legalDelivery,
      });

      await prisma.ball.update({
        where: { id: ball.id },
        data: { commentary },
      });

      hub.broadcast(matchId, { type: 'commentary', seq, commentary });
    } catch (err) {
      console.error('[Ball] Commentary generation failed:', err);
      // Fallback commentary
      const fallback = `${ball.totalRuns} run${ball.totalRuns !== 1 ? 's' : ''} scored.`;
      await prisma.ball.update({ where: { id: ball.id }, data: { commentary: fallback } }).catch(() => {});
    }
  });
}

async function scorePredictionsForOver(matchId: string, innings: number, overNumber: number): Promise<void> {
  try {
    // Calculate runs in that over
    const overBalls = await prisma.ball.findMany({
      where: { matchId, innings, overNumber },
    });
    const overRuns = overBalls.reduce((s: number, b: { totalRuns: number }) => s + b.totalRuns, 0);
    const actualBucket = getBucket(overRuns);

    // over in predictions is 1-indexed, overNumber is 0-indexed
    const over1Indexed = overNumber + 1;

    const predictions = await prisma.prediction.findMany({
      where: { matchId, innings, over: over1Indexed, status: 'pending' },
    });

    for (const pred of predictions) {
      const points = calculatePoints(pred.bucket, actualBucket);
      let status: string;
      if (pred.bucket === actualBucket) status = 'won_exact';
      else if (points > 0) status = 'won_adjacent';
      else status = 'lost';

      await prisma.prediction.update({
        where: { id: pred.id },
        data: { points, status },
      });
    }

    console.log(`[Predictions] Scored over ${over1Indexed}: ${predictions.length} predictions, bucket=${actualBucket}, runs=${overRuns}`);
  } catch (err) {
    console.error('[Predictions] Scoring error:', err);
  }
}
