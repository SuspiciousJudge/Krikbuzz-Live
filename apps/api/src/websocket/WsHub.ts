import WebSocket from 'ws';
import { getRedis, getRedisSubscriber, isRedisAvailable } from '../config/redis';
import { WS_CHANNEL_PREFIX } from '../../../../packages/shared/constants';

interface WsClient {
  ws: WebSocket;
  matchId: string;
  lastSeq: number;
  replaying: boolean;
  queue: unknown[];
}

class WsHub {
  private clients = new Map<string, Set<WsClient>>();
  private subscribedChannels = new Set<string>();

  addClient(client: WsClient): void {
    const key = client.matchId;
    if (!this.clients.has(key)) {
      this.clients.set(key, new Set());
      this.setupRedisSubscription(key);
    }
    this.clients.get(key)!.add(client);
    console.log(`[WsHub] Client added matchId=${client.matchId} lastSeq=${client.lastSeq} total=${this.clients.get(key)!.size}`);
  }

  removeClient(client: WsClient): void {
    const key = client.matchId;
    this.clients.get(key)?.delete(client);
    console.log(`[WsHub] Client removed matchId=${client.matchId}`);
  }

  broadcast(matchId: string, message: unknown): void {
    const data = JSON.stringify(message);

    if (isRedisAvailable()) {
      const redis = getRedis();
      redis?.publish(`${WS_CHANNEL_PREFIX}${matchId}`, data).catch((err) =>
        console.error('[WsHub] Redis publish error:', err)
      );
    } else {
      this.localBroadcast(matchId, message);
    }
  }

  private localBroadcast(matchId: string, message: unknown): void {
    const data = JSON.stringify(message);
    const clients = this.clients.get(matchId);
    if (!clients) return;

    for (const client of clients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;

      if (client.replaying) {
        client.queue.push(message);
      } else {
        this.sendToClient(client, data);
      }
    }
  }

  sendToClient(client: WsClient, data: string): void {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(data);
    }
  }

  flushQueue(client: WsClient): void {
    const queued = [...client.queue];
    client.queue = [];
    client.replaying = false;

    for (const msg of queued) {
      this.sendToClient(client, JSON.stringify(msg));
    }
  }

  private setupRedisSubscription(matchId: string): void {
    if (!isRedisAvailable()) return;

    const sub = getRedisSubscriber();
    if (!sub) return;

    const channel = `${WS_CHANNEL_PREFIX}${matchId}`;
    if (this.subscribedChannels.has(channel)) return;

    // Wire message handler exactly once; it routes all channels via the prefix
    if (this.subscribedChannels.size === 0) {
      sub.on('message', (ch: string, data: string) => {
        const mId = ch.replace(WS_CHANNEL_PREFIX, '');
        try {
          this.localBroadcast(mId, JSON.parse(data));
        } catch (e) {
          console.error('[WsHub] Failed to parse Redis message:', e);
        }
      });
    }

    sub.subscribe(channel, (err) => {
      if (err) console.error('[WsHub] Redis subscribe error:', err);
    });

    this.subscribedChannels.add(channel);
    console.log(`[WsHub] Subscribed to Redis channel: ${channel}`);
  }

  getClientCount(matchId: string): number {
    return this.clients.get(matchId)?.size || 0;
  }
}

let hub: WsHub | null = null;

export function getWsHub(): WsHub {
  if (!hub) hub = new WsHub();
  return hub;
}

export type { WsClient };
