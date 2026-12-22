import Redis from 'ioredis';
import { config } from './index';

let redisClient: Redis | null = null;
let redisSubscriber: Redis | null = null;
let redisAvailable = false;

export function getRedis(): Redis | null {
  return redisClient;
}

export function getRedisSubscriber(): Redis | null {
  return redisSubscriber;
}

export function isRedisAvailable(): boolean {
  return redisAvailable;
}

export async function connectRedis(): Promise<void> {
  if (!config.redisUrl) return;

  try {
    redisClient = new Redis(config.redisUrl, {
      lazyConnect: true,
      enableOfflineQueue: false,
      retryStrategy: (times) => {
        if (times > 3) return null;
        return Math.min(times * 200, 2000);
      },
    });

    redisSubscriber = new Redis(config.redisUrl, {
      lazyConnect: true,
      enableOfflineQueue: false,
      retryStrategy: (times) => {
        if (times > 3) return null;
        return Math.min(times * 200, 2000);
      },
    });

    await redisClient.connect();
    await redisSubscriber.connect();
    redisAvailable = true;
    console.log('[Redis] Connected');
  } catch (err) {
    console.warn('[Redis] Not available, using in-memory fanout:', err instanceof Error ? err.message : err);
    redisClient = null;
    redisSubscriber = null;
    redisAvailable = false;
  }
}

export async function disconnectRedis(): Promise<void> {
  if (redisClient) await redisClient.quit().catch(() => {});
  if (redisSubscriber) await redisSubscriber.quit().catch(() => {});
}
