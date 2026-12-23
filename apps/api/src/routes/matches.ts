import { Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { authenticate, requireRole, AuthRequest } from '../middleware/auth';
import { createError } from '../middleware/errorHandler';
import { getSimulatorService } from '../simulator/SimulatorService';
import { calculateOvers, calculateRunRate } from '../../../../packages/shared/constants';
import { getWsHub } from '../websocket/WsHub';

const router = Router();

// GET /api/matches
router.get('/', async (_req, res, next) => {
  try {
    const matches = await prisma.match.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return res.json(
      matches.map((m) => ({
        id: m.id,
        name: m.name,
        status: m.status,
        currentInnings: m.currentInnings,
        currentScore: m.currentScore,
        currentWickets: m.currentWickets,
        currentOver: calculateOvers(m.legalBallsCount),
      }))
    );
  } catch (err) {
    return next(err);
  }
});

// POST /api/matches (admin only) - create a match
const createMatchSchema = z.object({
  id: z.string().min(1).max(50).regex(/^[a-z0-9-]+$/, 'ID must be lowercase letters, numbers, hyphens'),
  name: z.string().min(1).max(100),
  teamA: z.string().min(1).max(50),
  teamB: z.string().min(1).max(50),
});

router.post('/', authenticate, requireRole('admin'), async (req: AuthRequest, res, next) => {
  try {
    const body = createMatchSchema.safeParse(req.body);
    if (!body.success) return next(createError(body.error.errors[0].message, 400));
    const { id, name, teamA, teamB } = body.data;
    const existing = await prisma.match.findUnique({ where: { id } });
    if (existing) return next(createError('Match with this ID already exists', 409));
    const match = await prisma.match.create({
      data: { id, name, teamA, teamB, status: 'LIVE', currentInnings: 1 },
    });
    return res.status(201).json(match);
  } catch (err) {
    return next(err);
  }
});

// GET /api/matches/:id
router.get('/:id', async (req, res, next) => {
  try {
    const match = await prisma.match.findUnique({ where: { id: req.params.id } });
    if (!match) return next(createError('Match not found', 404));
    return res.json({
      id: match.id,
      name: match.name,
      status: match.status,
      teamA: match.teamA,
      teamB: match.teamB,
      currentInnings: match.currentInnings,
      currentScore: match.currentScore,
      currentWickets: match.currentWickets,
      currentOver: calculateOvers(match.legalBallsCount),
      runRate: calculateRunRate(match.currentScore, match.legalBallsCount),
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/matches/:id/balls?since=<seq>&limit=<n>
router.get('/:id/balls', async (req, res, next) => {
  try {
    const since = parseInt(req.query.since as string || '0', 10);
    const limit = Math.min(parseInt(req.query.limit as string || '300', 10), 500);
    const balls = await prisma.ball.findMany({
      where: { matchId: req.params.id, seq: { gt: since } },
      orderBy: { seq: 'asc' },
      take: limit,
    });
    return res.json({ balls });
  } catch (err) {
    return next(err);
  }
});

// POST /api/matches/:id/simulate (admin only) - manual ball
router.post('/:id/simulate', authenticate, requireRole('admin'), async (req: AuthRequest, res, next) => {
  try {
    const sim = getSimulatorService();
    if (!sim) return next(createError('Simulator not available', 503));
    const ball = await sim.generateBall(req.params.id);
    return res.json({ ball });
  } catch (err) {
    return next(err);
  }
});

// POST /api/matches/:id/simulator/stop (admin only)
router.post('/:id/simulator/stop', authenticate, requireRole('admin'), async (_req: AuthRequest, res) => {
  const sim = getSimulatorService();
  sim.stopAutoSimulator();
  return res.json({ status: 'stopped' });
});

// POST /api/matches/:id/simulator/start (admin only)
router.post('/:id/simulator/start', authenticate, requireRole('admin'), async (req: AuthRequest, res) => {
  const sim = getSimulatorService();
  sim.startAutoSimulator(req.params.id);
  return res.json({ status: 'started' });
});

// GET /api/matches/:id/leaderboard
router.get('/:id/leaderboard', async (req, res, next) => {
  try {
    const predictions = await prisma.prediction.findMany({
      where: { matchId: req.params.id },
      include: { user: { select: { id: true, name: true } } },
    });

    const userMap = new Map<string, { name: string; points: number; exact: number }>();
    for (const p of predictions) {
      const existing = userMap.get(p.userId) || { name: p.user.name, points: 0, exact: 0 };
      existing.points += p.points;
      if (p.status === 'won_exact') existing.exact += 1;
      userMap.set(p.userId, existing);
    }

    const sorted = Array.from(userMap.entries())
      .map(([userId, data]) => ({ userId, ...data }))
      .sort((a, b) => b.points - a.points || b.exact - a.exact);

    return res.json(
      sorted.map((entry, i) => ({
        rank: i + 1,
        userId: entry.userId,
        name: entry.name,
        points: entry.points,
      }))
    );
  } catch (err) {
    return next(err);
  }
});

// POST /api/matches/:id/predictions
const predictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

router.post('/:id/predictions', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const body = predictionSchema.safeParse(req.body);
    if (!body.success) return next(createError(body.error.errors[0].message, 400));

    const { innings, over, bucket } = body.data;
    const userId = req.user!.userId;
    const matchId = req.params.id;

    // All reads and the write happen in a single serializable transaction to
    // prevent TOCTOU: without this, two concurrent requests can both pass the
    // ball-exists check and both pass the findUnique check, then one will fail
    // with a P2002 unique-constraint violation instead of a clean 409.
    try {
      const prediction = await prisma.$transaction(async (tx) => {
        // Lock check: reject if the over has already begun
        const firstBall = await tx.ball.findFirst({
          where: { matchId, innings, overNumber: over - 1, legalDelivery: true },
          orderBy: { seq: 'asc' },
        });
        if (firstBall) {
          throw Object.assign(new Error('Prediction locked: over has already started'), { statusCode: 409 });
        }

        // Duplicate check inside the same transaction
        const existing = await tx.prediction.findUnique({
          where: { userId_matchId_innings_over: { userId, matchId, innings, over } },
        });
        if (existing) {
          throw Object.assign(new Error('You have already made a prediction for this over'), { statusCode: 409 });
        }

        return tx.prediction.create({
          data: { userId, matchId, innings, over, bucket, status: 'pending', points: 0 },
        });
      });
      return res.status(201).json(prediction);
    } catch (err: unknown) {
      // Bubble up explicit 4xx errors set above
      const e = err as Error & { statusCode?: number; code?: string };
      if (e.statusCode) return next(createError(e.message, e.statusCode));
      // Handle any remaining concurrent-duplicate race
      if (e.code === 'P2002') return next(createError('You have already made a prediction for this over', 409));
      return next(err);
    }
  } catch (err) {
    return next(err);
  }
});

// POST /api/matches/:id/chat
const chatSchema = z.object({
  text: z.string().min(1, 'Message cannot be empty').max(500, 'Message too long'),
});

router.post('/:id/chat', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const body = chatSchema.safeParse(req.body);
    if (!body.success) return next(createError(body.error.errors[0].message, 400));

    const { text } = body.data;
    const userId = req.user!.userId;
    const matchId = req.params.id;

    // Rate limiting check
    const { checkChatRateLimit } = await import('../services/RateLimitService');
    const limited = await checkChatRateLimit(userId, matchId);
    if (limited) {
      res.status(429).json({ error: 'Rate limit exceeded: 5 messages per 10 seconds' });
      return;
    }

    // AI moderation
    const { getAIProvider } = await import('../ai/AIProviderFactory');
    const ai = getAIProvider();
    const modResult = await ai.moderateMessage(text);

    if (!modResult.allowed) {
      res.status(422).json({ error: 'Message blocked by moderation' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    const message = await prisma.chatMessage.create({
      data: { matchId, userId, text, moderationStatus: 'allowed' },
    });

    const wsMessage = {
      type: 'chat' as const,
      message: {
        id: message.id,
        matchId: message.matchId,
        userId: message.userId,
        userName: user?.name || 'Unknown',
        text: message.text,
        moderationStatus: 'allowed' as const,
        createdAt: message.createdAt.toISOString(),
      },
    };

    const hub = getWsHub();
    hub.broadcast(matchId, wsMessage);

    return res.status(201).json(wsMessage.message);
  } catch (err) {
    return next(err);
  }
});

// GET /api/matches/:id/chat
router.get('/:id/chat', async (req, res, next) => {
  try {
    const messages = await prisma.chatMessage.findMany({
      where: { matchId: req.params.id, moderationStatus: 'allowed' },
      orderBy: { createdAt: 'asc' },
      take: 100,
      include: { user: { select: { name: true } } },
    });
    return res.json(
      messages.map((m) => ({
        id: m.id,
        matchId: m.matchId,
        userId: m.userId,
        userName: m.user.name,
        text: m.text,
        moderationStatus: m.moderationStatus,
        createdAt: m.createdAt.toISOString(),
      }))
    );
  } catch (err) {
    return next(err);
  }
});

// POST /api/matches/:id/ask
const askSchema = z.object({
  question: z.string().min(1).max(500),
});

router.post('/:id/ask', async (req, res, next) => {
  try {
    const body = askSchema.safeParse(req.body);
    if (!body.success) return next(createError(body.error.errors[0].message, 400));

    const { question } = body.data;
    const matchId = req.params.id;

    const { buildMatchContext } = await import('../services/MatchContextService');
    const context = await buildMatchContext(matchId);

    const { getAIProvider } = await import('../ai/AIProviderFactory');
    const ai = getAIProvider();
    const answer = await ai.answerMatchQuestion(question, context);

    return res.json({ answer });
  } catch (err) {
    return next(err);
  }
});

export default router;
