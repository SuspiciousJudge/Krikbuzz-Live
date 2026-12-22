import path from 'path';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const dotenv = require('dotenv');
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

import http from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config';
import { connectRedis } from './config/redis';
import authRouter from './routes/auth';
import matchesRouter from './routes/matches';
import { errorHandler } from './middleware/errorHandler';
import { attachWsServer } from './websocket/WsServer';
import { startDemoSimulator } from './simulator/SimulatorService';

const app = express();

// Security & middleware
app.use(helmet({ crossOriginEmbedderPolicy: false }));
app.use(cors({ origin: config.corsOrigin, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Routes
app.use('/api/auth', authRouter);
app.use('/api/matches', matchesRouter);

// 404
app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Error handler
app.use(errorHandler);

async function bootstrap() {
  // Connect Redis (non-blocking, optional)
  await connectRedis();

  const server = http.createServer(app);
  attachWsServer(server);

  server.listen(config.port, () => {
    console.log(`[Server] Started on port ${config.port} (${config.nodeEnv})`);
    console.log(`[Server] WebSocket available at ws://localhost:${config.port}/ws`);
  });

  // Start demo simulator after a short delay to allow DB connections to stabilize
  setTimeout(() => {
    startDemoSimulator().catch((err) => {
      console.error('[Simulator] Failed to start demo:', err);
    });
  }, 2000);

  // Graceful shutdown
  const shutdown = async () => {
    console.log('[Server] Shutting down...');
    server.close();
    const { disconnectRedis } = await import('./config/redis');
    await disconnectRedis();
    const { prisma } = await import('./config/prisma');
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

bootstrap().catch((err) => {
  console.error('[Bootstrap] Fatal error:', err);
  process.exit(1);
});
