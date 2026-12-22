/**
 * WsHub unit tests: Redis subscription multi-match fix, local broadcast,
 * queue flush with dedup, and 50-client load behaviour.
 */
import WebSocket from 'ws';

// Controls whether the redis mock reports itself as available
let _redisAvailable = false;

const mockSub = {
  channels: [] as string[],
  handler: null as ((ch: string, data: string) => void) | null,
  subscribe: jest.fn((ch: string, _cb?: (err: Error | null) => void) => {
    mockSub.channels.push(ch);
  }),
  on: jest.fn((event: string, fn: unknown) => {
    if (event === 'message') mockSub.handler = fn as (ch: string, data: string) => void;
  }),
};

// Mock redis at the path WsHub resolves to (relative to apps/api/src/websocket/WsHub.ts)
jest.mock('../../apps/api/src/config/redis', () => ({
  isRedisAvailable: () => _redisAvailable,
  getRedis: () => null,
  getRedisSubscriber: () => mockSub,
}));

// WsHub imports constants via a direct relative path; the real file exists so no mock needed.

function makeWs(open = true): WebSocket {
  return { readyState: open ? WebSocket.OPEN : WebSocket.CLOSED, send: jest.fn() } as unknown as WebSocket;
}

function makeClient(matchId: string, ws?: WebSocket) {
  return { ws: ws || makeWs(), matchId, lastSeq: 0, replaying: false, queue: [] };
}

// Use a fresh hub instance per test via isolateModules
function freshHub(): ReturnType<typeof import('../../apps/api/src/websocket/WsHub')['getWsHub']> {
  let hub!: ReturnType<typeof import('../../apps/api/src/websocket/WsHub')['getWsHub']>;
  jest.isolateModules(() => {
    // Re-declare mocks for the isolated scope
    jest.mock('../../apps/api/src/config/redis', () => ({
      isRedisAvailable: () => _redisAvailable,
      getRedis: () => null,
      getRedisSubscriber: () => mockSub,
    }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getWsHub } = require('../../apps/api/src/websocket/WsHub');
    hub = getWsHub();
  });
  return hub;
}

// -------------------------------------------------------------------------

describe('WsHub – local broadcast (no Redis)', () => {
  beforeEach(() => {
    _redisAvailable = false;
    mockSub.channels = [];
    mockSub.handler = null;
    mockSub.subscribe.mockClear();
    mockSub.on.mockClear();
  });

  test('sends to all OPEN clients for a match', () => {
    const hub = freshHub();
    const ws1 = makeWs();
    const ws2 = makeWs();
    hub.addClient(makeClient('demo', ws1));
    hub.addClient(makeClient('demo', ws2));
    hub.broadcast('demo', { type: 'ball', seq: 1 });
    expect((ws1.send as jest.Mock).mock.calls.length).toBe(1);
    expect((ws2.send as jest.Mock).mock.calls.length).toBe(1);
  });

  test('queues to replaying clients, then flushes them', () => {
    const hub = freshHub();
    const ws = makeWs();
    const client = makeClient('demo', ws);
    client.replaying = true;
    hub.addClient(client);
    hub.broadcast('demo', { type: 'ball', seq: 1 });
    hub.broadcast('demo', { type: 'ball', seq: 2 });
    expect((ws.send as jest.Mock).mock.calls.length).toBe(0);
    expect(client.queue.length).toBe(2);
    hub.flushQueue(client);
    expect(client.replaying).toBe(false);
    expect(client.queue.length).toBe(0);
    expect((ws.send as jest.Mock).mock.calls.length).toBe(2);
  });

  test('skips CLOSED WebSocket connections', () => {
    const hub = freshHub();
    const ws = makeWs(false);
    hub.addClient(makeClient('demo', ws));
    hub.broadcast('demo', { type: 'ball', seq: 1 });
    expect((ws.send as jest.Mock).mock.calls.length).toBe(0);
  });

  test('50-client load: all receive messages', () => {
    const hub = freshHub();
    const clients = Array.from({ length: 50 }, () => {
      const ws = makeWs();
      hub.addClient(makeClient('demo', ws));
      return ws;
    });
    hub.broadcast('demo', { type: 'ball', seq: 1 });
    for (const ws of clients) {
      expect((ws.send as jest.Mock).mock.calls.length).toBe(1);
    }
  });

  test('removeClient stops delivery', () => {
    const hub = freshHub();
    const ws = makeWs();
    const client = makeClient('demo', ws);
    hub.addClient(client);
    hub.removeClient(client);
    hub.broadcast('demo', { type: 'ball', seq: 1 });
    expect((ws.send as jest.Mock).mock.calls.length).toBe(0);
  });
});

describe('WsHub – Redis subscription multi-match fix', () => {
  beforeEach(() => {
    _redisAvailable = true;
    mockSub.channels = [];
    mockSub.handler = null;
    mockSub.subscribe.mockClear();
    mockSub.on.mockClear();
  });

  test('subscribes to Redis channel for each distinct matchId', () => {
    const hub = freshHub();
    hub.addClient(makeClient('demo'));
    hub.addClient(makeClient('match2'));
    hub.addClient(makeClient('match3'));
    expect(mockSub.subscribe).toHaveBeenCalledWith('match:demo', expect.any(Function));
    expect(mockSub.subscribe).toHaveBeenCalledWith('match:match2', expect.any(Function));
    expect(mockSub.subscribe).toHaveBeenCalledWith('match:match3', expect.any(Function));
    expect(mockSub.subscribe).toHaveBeenCalledTimes(3);
  });

  test('wires message handler exactly once regardless of match count', () => {
    const hub = freshHub();
    hub.addClient(makeClient('demo'));
    hub.addClient(makeClient('match2'));
    const messageCalls = (mockSub.on as jest.Mock).mock.calls.filter((c: unknown[]) => c[0] === 'message');
    expect(messageCalls.length).toBe(1);
  });

  test('adding a second client for the same match does not re-subscribe', () => {
    const hub = freshHub();
    hub.addClient(makeClient('demo'));
    hub.addClient(makeClient('demo'));
    expect(mockSub.subscribe).toHaveBeenCalledTimes(1);
  });

  test('Redis message routes to correct match clients only', () => {
    const hub = freshHub();
    const ws1 = makeWs();
    const ws2 = makeWs();
    hub.addClient(makeClient('demo', ws1));
    hub.addClient(makeClient('match2', ws2));

    expect(mockSub.handler).not.toBeNull();
    mockSub.handler!('match:demo', JSON.stringify({ type: 'ball', seq: 42 }));

    expect((ws1.send as jest.Mock).mock.calls.length).toBe(1);
    expect((ws2.send as jest.Mock).mock.calls.length).toBe(0);
  });
});
