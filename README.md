# Krikbuzz Live 🏏

A mobile-first, real-time cricket match centre with live WebSocket streaming, ball-by-ball commentary, AI analysis, fan predictions, and live chat.

## Architecture

```
                 ┌──────────────────┐
                 │   Next.js Web    │
                 │  (port 3000)     │
                 └────────┬─────────┘
                          │
                 REST + WebSocket
                          │
                 ┌────────▼─────────┐
                 │ Node/Express API  │
                 │  (port 4000)      │
                 └───────┬─┬────────┘
                         │ │
              ┌──────────┘ └──────────┐
              ▼                       ▼
        ┌───────────┐           ┌──────────┐
        │ PostgreSQL│           │  Redis   │
        │ (port 5432│           │(port 6379│
        └───────────┘           └────┬─────┘
                                     │
                              Pub/Sub Events
```

**Ball flow:**
```
Simulator → BallService → Postgres → EventBus → WsHub → WebSocket clients
                                                    ↓
                                        AI commentary (async, non-blocking)
```

## Quick Start

```bash
git clone ...
cd krikbuzz-live
npm install
cp .env.example .env
docker compose up -d postgres redis
npm run db:migrate
npm run db:seed
npm run dev
```

Frontend: http://localhost:3000  
Backend: http://localhost:4000  
WebSocket: ws://localhost:4000/ws

## Docker (Full Stack)

```bash
docker compose up
```

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| DATABASE_URL | - | PostgreSQL connection string |
| REDIS_URL | - | Redis connection string (optional) |
| JWT_SECRET | - | JWT signing secret |
| AI_PROVIDER | mock | `gemini` or `mock` |
| GEMINI_API_KEY | - | Only needed if AI_PROVIDER=gemini |
| ADMIN_EMAIL | admin@krikbuzz.com | Seeded admin email |
| ADMIN_PASSWORD | admin123 | Seeded admin password |
| NEXT_PUBLIC_API_URL | http://localhost:4000 | API URL for frontend |
| NEXT_PUBLIC_WS_URL | ws://localhost:4000 | WebSocket URL for frontend |

## API Endpoints

See [docs/API.md](docs/API.md)

## WebSocket Protocol

See [docs/WEBSOCKET.md](docs/WEBSOCKET.md)

## Evaluator Walkthrough

See [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md)

## Testing

```bash
npm test
```

## Key Design Decisions

### Race-condition-safe reconnect
Client registers in `replaying` state BEFORE DB query. Live balls are queued during replay, then flushed with deduplication.

### Non-blocking AI commentary  
Ball is persisted + broadcast FIRST. AI commentary is generated asynchronously via `setImmediate`. Fallback commentary generated if AI fails.

### Legal ball handling
Overs count LEGAL deliveries only. `legalBallsCount` is tracked separately. Wide/no-ball increments seq but not over count.

### Sequence generation
Sequence is assigned within a database transaction using `SELECT ... FOR UPDATE` via Prisma transactions, preventing race conditions.

### Redis optional
Redis Pub/Sub is used when available for multi-instance scaling. Falls back to in-memory fanout for single-instance development.

### Prediction locking
Predictions locked when first legal ball of that over is detected. Unique constraint `(userId, matchId, innings, over)` enforced at DB level.

## 100,000 Fan Scaling

See [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md#q3-what-breaks-first-at-100000-fans)
