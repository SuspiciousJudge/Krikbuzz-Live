/**
 * Contract tests for the Krikbuzz API.
 * These require a running server + database.
 * Run after: docker compose up -d postgres && npm run db:migrate && npm run db:seed
 */

const API_URL = process.env.API_URL || 'http://localhost:4000';

async function fetchAPI(path: string, options: RequestInit = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const body = await res.json();
  return { status: res.status, body };
}

describe('GET /api/health', () => {
  it('returns 200 with status ok', async () => {
    const { status, body } = await fetchAPI('/api/health');
    expect(status).toBe(200);
    expect(body.status).toBe('ok');
  });
});

describe('POST /api/auth/signup', () => {
  const email = `test-${Date.now()}@example.com`;

  it('creates a fan account', async () => {
    const { status, body } = await fetchAPI('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password: 'password123', name: 'TestUser' }),
    });
    expect(status).toBe(201);
    expect(body.token).toBeTruthy();
    expect(body.user.email).toBe(email);
    expect(body.user.role).toBe('fan');
  });

  it('rejects duplicate email', async () => {
    const { status } = await fetchAPI('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password: 'password123', name: 'TestUser' }),
    });
    expect(status).toBe(409);
  });

  it('rejects short password', async () => {
    const { status } = await fetchAPI('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email: 'x@x.com', password: 'short', name: 'X' }),
    });
    expect(status).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  const email = `login-test-${Date.now()}@example.com`;
  let token: string;

  beforeAll(async () => {
    await fetchAPI('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password: 'password123', name: 'LoginTest' }),
    });
  });

  it('returns token and user on valid credentials', async () => {
    const { status, body } = await fetchAPI('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password: 'password123' }),
    });
    expect(status).toBe(200);
    expect(body.token).toBeTruthy();
    token = body.token;
  });

  it('returns 401 for wrong password', async () => {
    const { status } = await fetchAPI('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password: 'wrong' }),
    });
    expect(status).toBe(401);
  });
});

describe('GET /api/matches', () => {
  it('returns matches array', async () => {
    const { status, body } = await fetchAPI('/api/matches');
    expect(status).toBe(200);
    expect(Array.isArray(body)).toBe(true);
  });

  it('contains the demo match', async () => {
    const { body } = await fetchAPI('/api/matches');
    const demo = body.find((m: { id: string }) => m.id === 'demo');
    expect(demo).toBeTruthy();
    expect(demo.name).toBeTruthy();
  });
});

describe('GET /api/matches/demo/balls', () => {
  it('returns balls array', async () => {
    const { status, body } = await fetchAPI('/api/matches/demo/balls?since=0');
    expect(status).toBe(200);
    expect(Array.isArray(body.balls)).toBe(true);
  });

  it('respects since parameter', async () => {
    const { body: all } = await fetchAPI('/api/matches/demo/balls?since=0');
    if (all.balls.length > 2) {
      const firstSeq = all.balls[0].seq;
      const { body: partial } = await fetchAPI(`/api/matches/demo/balls?since=${firstSeq}`);
      expect(partial.balls[0]?.seq).toBe(firstSeq + 1);
    }
  });

  it('returns empty array for since=large', async () => {
    const { body } = await fetchAPI('/api/matches/demo/balls?since=999999');
    expect(body.balls).toEqual([]);
  });
});

describe('POST /api/matches/demo/simulate (admin only)', () => {
  let fanToken: string;
  let adminToken: string;

  beforeAll(async () => {
    // Create fan
    const email = `fan-${Date.now()}@test.com`;
    const { body } = await fetchAPI('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password: 'password123', name: 'Fan' }),
    });
    fanToken = body.token;

    // Login as admin
    const adminRes = await fetchAPI('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: process.env.ADMIN_EMAIL || 'admin@krikbuzz.com',
        password: process.env.ADMIN_PASSWORD || 'admin123',
      }),
    });
    adminToken = adminRes.body.token;
  });

  it('returns 403 for fan', async () => {
    const { status } = await fetchAPI('/api/matches/demo/simulate', {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
    });
    expect(status).toBe(403);
  });

  it('returns 401 without token', async () => {
    const { status } = await fetchAPI('/api/matches/demo/simulate', { method: 'POST' });
    expect(status).toBe(401);
  });

  it('succeeds for admin', async () => {
    if (!adminToken) return; // Skip if admin not set up
    const { status, body } = await fetchAPI('/api/matches/demo/simulate', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(status).toBe(200);
    expect(body.ball).toBeTruthy();
  });
});
