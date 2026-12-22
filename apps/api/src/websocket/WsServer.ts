import { IncomingMessage, Server } from 'http';
import WebSocket, { WebSocketServer } from 'ws';
import { URL } from 'url';
import { prisma } from '../config/prisma';
import { getWsHub, WsClient } from './WsHub';

export function attachWsServer(server: Server): void {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', async (ws: WebSocket, req: IncomingMessage) => {
    const rawUrl = `http://localhost${req.url}`;
    const url = new URL(rawUrl);
    const matchId = url.searchParams.get('matchId') || '';
    const since = parseInt(url.searchParams.get('since') || '0', 10);

    if (!matchId) {
      ws.close(1008, 'matchId required');
      return;
    }

    console.log(`[WS] Connected matchId=${matchId} since=${since}`);

    const hub = getWsHub();
    const client: WsClient = {
      ws,
      matchId,
      lastSeq: since,
      replaying: true,
      queue: [],
    };

    // Register client immediately (in replaying state) BEFORE querying DB
    // This ensures no ball is lost between DB query and subscription
    hub.addClient(client);

    // Send connection ack
    ws.send(JSON.stringify({ type: 'connection', status: 'replaying', seq: since }));

    try {
      // Retrieve missed balls (seq > since)
      const missedBalls = await prisma.ball.findMany({
        where: { matchId, seq: { gt: since } },
        orderBy: { seq: 'asc' },
      });

      // Replay missed balls in order
      for (const ball of missedBalls) {
        if (ws.readyState !== WebSocket.OPEN) break;
        ws.send(JSON.stringify({ type: 'ball', seq: ball.seq, ball }));
        client.lastSeq = ball.seq;
      }

      // After replay, flush any queued live messages (deduplicated)
      const queued = [...client.queue];
      client.queue = [];
      client.replaying = false;

      for (const msg of queued) {
        const m = msg as { seq?: number };
        // Skip if already replayed (avoid duplicates at boundary)
        if (m.seq !== undefined && m.seq <= client.lastSeq) continue;
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(msg));
          if (m.seq !== undefined) client.lastSeq = m.seq;
        }
      }

      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'connection', status: 'live', seq: client.lastSeq }));
      }
    } catch (err) {
      console.error('[WS] Replay error:', err);
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'error', message: 'Replay failed' }));
      }
    }

    ws.on('message', (data) => {
      // Handle ping/pong or ignore client messages
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
      } catch {}
    });

    ws.on('close', () => {
      hub.removeClient(client);
      console.log(`[WS] Disconnected matchId=${matchId}`);
    });

    ws.on('error', (err) => {
      console.error('[WS] Error:', err.message);
      hub.removeClient(client);
    });
  });

  console.log('[WS] WebSocket server attached');
}
