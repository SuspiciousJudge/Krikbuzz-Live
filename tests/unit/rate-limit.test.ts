// Rate limit unit test (in-memory mode)
// We test the sliding window logic by directly exercising checkChatRateLimit

// Mock redis to unavailable so in-memory path is used
jest.mock('../../apps/api/src/config/redis', () => ({
  isRedisAvailable: () => false,
  getRedis: () => null,
}));

import { checkChatRateLimit } from '../../apps/api/src/services/RateLimitService';

describe('checkChatRateLimit', () => {
  it('allows first 5 messages', async () => {
    const userId = `test-${Date.now()}`;
    const matchId = 'demo';
    for (let i = 0; i < 5; i++) {
      const limited = await checkChatRateLimit(userId, matchId);
      expect(limited).toBe(false);
    }
  });

  it('blocks 6th message in window', async () => {
    const userId = `block-${Date.now()}`;
    const matchId = 'demo';
    for (let i = 0; i < 5; i++) {
      await checkChatRateLimit(userId, matchId);
    }
    const limited = await checkChatRateLimit(userId, matchId);
    expect(limited).toBe(true);
  });
});
