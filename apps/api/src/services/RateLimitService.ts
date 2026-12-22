import { getRedis, isRedisAvailable } from '../config/redis';
import { CHAT_RATE_LIMIT_COUNT, CHAT_RATE_LIMIT_WINDOW_MS } from '../../../../packages/shared/constants';

// In-memory fallback store: key -> timestamps[]
const memStore = new Map<string, number[]>();

export async function checkChatRateLimit(userId: string, matchId: string): Promise<boolean> {
  const key = `chat:ratelimit:${userId}:${matchId}`;
  const now = Date.now();
  const windowStart = now - CHAT_RATE_LIMIT_WINDOW_MS;

  if (isRedisAvailable()) {
    const redis = getRedis()!;
    const pipeline = redis.pipeline();
    // Add current timestamp and remove old ones
    pipeline.zadd(key, now, `${now}`);
    pipeline.zremrangebyscore(key, '-inf', windowStart);
    pipeline.zcard(key);
    pipeline.pexpire(key, CHAT_RATE_LIMIT_WINDOW_MS);
    const results = await pipeline.exec();
    const count = (results?.[2]?.[1] as number) || 0;
    return count > CHAT_RATE_LIMIT_COUNT;
  }

  // In-memory sliding window
  const timestamps = memStore.get(key) || [];
  const filtered = timestamps.filter((t) => t > windowStart);
  filtered.push(now);
  memStore.set(key, filtered);

  // Cleanup old entries periodically
  if (Math.random() < 0.01) {
    for (const [k, v] of memStore.entries()) {
      const fresh = v.filter((t) => t > Date.now() - CHAT_RATE_LIMIT_WINDOW_MS);
      if (fresh.length === 0) memStore.delete(k);
      else memStore.set(k, fresh);
    }
  }

  return filtered.length > CHAT_RATE_LIMIT_COUNT;
}
