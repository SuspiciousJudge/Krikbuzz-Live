/**
 * WebSocket integration test.
 * Requires a running server: npm run dev (apps/api)
 */

const WS_URL = process.env.WS_URL || 'ws://localhost:4000';
const API_URL = process.env.API_URL || 'http://localhost:4000';

function createWsClient(matchId: string, since = 0): Promise<{ ws: import('ws').WebSocket; messages: unknown[] }> {
  return new Promise((resolve, reject) => {
    const WebSocket = require('ws');
    const messages: unknown[] = [];
    const ws = new WebSocket(`${WS_URL}/ws?matchId=${matchId}&since=${since}`);

    ws.on('open', () => resolve({ ws, messages }));
    ws.on('message', (data: Buffer) => messages.push(JSON.parse(data.toString())));
    ws.on('error', reject);

    setTimeout(() => reject(new Error('WS connection timeout')), 5000);
  });
}

async function triggerBall(adminToken: string) {
  const res = await fetch(`${API_URL}/api/matches/demo/simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
  });
  return res.json();
}

async function getAdminToken(): Promise<string> {
  const res = await fetch(`${API_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: process.env.ADMIN_EMAIL || 'admin@krikbuzz.com',
      password: process.env.ADMIN_PASSWORD || 'admin123',
    }),
  });
  const data = await res.json();
  return data.token;
}

describe('WebSocket reconnect and replay', () => {
  let adminToken: string;

  beforeAll(async () => {
    adminToken = await getAdminToken();
  }, 10000);

  it('receives live balls', async () => {
    const { ws, messages } = await createWsClient('demo', 0);

    // Wait for live status
    await new Promise((r) => setTimeout(r, 500));

    // Trigger a ball
    await triggerBall(adminToken);

    // Wait for ball to arrive
    await new Promise((r) => setTimeout(r, 1000));
    ws.close();

    const ballMessages = messages.filter((m: unknown) => (m as { type: string }).type === 'ball');
    expect(ballMessages.length).toBeGreaterThan(0);
  }, 15000);

  it('replays missed balls on reconnect', async () => {
    // Connect to get current seq
    const { ws: ws1, messages: msgs1 } = await createWsClient('demo', 0);
    await new Promise((r) => setTimeout(r, 300));

    // Generate 3 balls
    await triggerBall(adminToken);
    await triggerBall(adminToken);
    await triggerBall(adminToken);
    await new Promise((r) => setTimeout(r, 500));

    // Get last seq seen
    const ballMsgs = msgs1.filter((m: unknown) => (m as { type: string }).type === 'ball') as Array<{ seq: number }>;
    const lastSeq = ballMsgs.length > 0 ? Math.max(...ballMsgs.map((m) => m.seq)) : 0;
    ws1.close();

    // Generate 2 more balls while disconnected
    await triggerBall(adminToken);
    await triggerBall(adminToken);
    await new Promise((r) => setTimeout(r, 200));

    // Reconnect with lastSeq
    const { ws: ws2, messages: msgs2 } = await createWsClient('demo', lastSeq);
    await new Promise((r) => setTimeout(r, 1500));
    ws2.close();

    // Should receive at least 2 replayed balls
    const replayedBalls = (msgs2.filter((m: unknown) => (m as { type: string }).type === 'ball') as Array<{ seq: number }>)
      .filter((m) => m.seq > lastSeq);
    expect(replayedBalls.length).toBeGreaterThanOrEqual(2);

    // Should be in order
    const seqs = replayedBalls.map((m) => m.seq);
    for (let i = 1; i < seqs.length; i++) {
      expect(seqs[i]).toBeGreaterThan(seqs[i - 1]);
    }
  }, 30000);
});
