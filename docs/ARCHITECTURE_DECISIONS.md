# Architecture Decisions

## ADR-001: Native `ws` over Socket.IO

**Decision:** Use the `ws` package directly instead of Socket.IO.

**Rationale:** The spec requires direct WebSocket API testing by the evaluator. Socket.IO uses a custom polling-then-upgrade protocol that wraps the native WebSocket API. Any client testing with `new WebSocket(...)` or `wscat` would fail to connect. `ws` is a thin RFC 6455 implementation with no protocol overhead.

**Trade-off:** Lose Socket.IO's automatic reconnect, namespace, and room abstractions. These are implemented manually: reconnect in `useMatchWebSocket.ts` (exponential backoff), rooms via `WsHub`'s `Map<matchId, Set<WsClient>>`.

---

## ADR-002: Redis Pub/Sub as Optional Fanout Layer

**Decision:** Publish to Redis when available; fall back to in-memory `localBroadcast` with zero code change.

**Rationale:** A single-instance dev server should work without Redis running. Production needs Redis for multi-instance fanout. `isRedisAvailable()` is checked on every broadcast; `connectRedis()` catches errors and sets the flag to false.

**Trade-off:** In-memory fanout is not shared across instances. This is acceptable for single-instance dev; for production, `REDIS_URL` must be set.

**Pattern:**
```
broadcast(matchId, msg)
  → if Redis: redis.publish('match:<matchId>', msg)
              ↓ (via Redis subscriber on each instance)
              localBroadcast(matchId, msg)
  → else:    localBroadcast(matchId, msg)
```

---

## ADR-003: Seq Generation via SELECT FOR UPDATE Lock

**Decision:** Lock the `Match` row at transaction start to serialize ball insertions.

**Rationale:** PostgreSQL's default READ COMMITTED isolation allows two concurrent transactions to both read `MAX(seq) = N` and both attempt `seq = N+1`. The `@@unique([matchId, seq])` constraint acts as a final safety net but causes an unhandled error. Locking the Match row ensures only one transaction runs at a time per match.

**Alternative considered:** A PostgreSQL sequence (`CREATE SEQUENCE match_<id>_seq`). Rejected because: (1) requires DDL per match, (2) adds operational complexity, (3) the lock approach is simpler and equally correct at the simulator's 3-second interval rate.

**Trade-off:** Ball insertions for the same match are serialized. At one ball per 3 seconds, this is negligible. Even at 100 balls/second, the lock hold time (< 5ms) would not be a bottleneck.

---

## ADR-004: Prediction Creation in a Single Transaction

**Decision:** Wrap the locking check, duplicate check, and `create` in one `prisma.$transaction`.

**Rationale:** Without a transaction, two concurrent requests can both pass the `findUnique` duplicate check before either commits. The second `create` throws `P2002` which previously returned an unhandled 500. Wrapping in a transaction and throwing tagged errors from within allows the outer handler to return a clean 409.

**Note on isolation:** `prisma.$transaction` uses READ COMMITTED by default. The check-then-create pattern is still a TOCTOU — but the unique constraint `@@unique([userId, matchId, innings, over])` guarantees correctness; the transaction just enables returning the right status code.

---

## ADR-005: AI Provider Pattern (Strategy + Fallback)

**Decision:** Define an `AIProvider` interface implemented by `GeminiProvider` and `MockAIProvider`. `GeminiProvider` falls back to `MockAIProvider` on any error.

**Rationale:** Gemini API calls can fail at any time (network, quota, invalid key). The live feed must never wait on the LLM. Two mechanisms enforce this:
1. `setImmediate(async () => { ... })` defers AI work until after `hub.broadcast()` returns.
2. `GeminiProvider.generateCommentary` has an inner try/catch that delegates to `MockAIProvider` on failure.

**MockAIProvider design:** Keyword-based, deterministic. This makes it unit-testable (mock-ai.test.ts). The grounding logic in `answerMatchQuestion` only uses the `context` object passed to it — it never guesses facts.

---

## ADR-006: Reconnect Race Condition Solution

**Decision:** Register the WebSocket client in `replaying=true` state BEFORE issuing the DB query for missed balls.

**Rationale:** The window between "client connects" and "first missed ball is replayed" can receive live broadcasts. If the client is not registered until after the replay finishes, those balls are dropped permanently.

**Sequence:**
```
1. client = { replaying: true, queue: [] }
2. hub.addClient(client)        ← registered; live balls → queue
3. db.findMany({ seq > since }) ← replay query
4. send each replayed ball
5. hub.flushQueue(client)       ← dedup: skip seq ≤ lastReplayed
6. client.replaying = false
```

The dedup step at flush time handles the boundary: if ball seq=100 is both replayed from DB and queued from a live broadcast during replay, it appears once in the stream.

---

## ADR-007: Over Number Indexing (0-indexed DB, 1-indexed API)

**Decision:** Store `overNumber` 0-indexed in the database (`Ball.overNumber`). Expose it 1-indexed in the Prediction API (`Prediction.over`).

**Rationale:** Calculating `Math.floor(legalBallsCount / 6)` naturally produces 0-indexed over numbers. Converting to 1-indexed at the API surface (`over - 1` → `overNumber`) matches user-facing cricket terminology ("Over 1 is in progress") while keeping arithmetic simple internally.

**Rule:** `Prediction.over` = `Ball.overNumber + 1`.

---

## ADR-008: bcryptjs over node-argon2 / native bcrypt

**Decision:** Use `bcryptjs` (pure JavaScript bcrypt) for password hashing.

**Rationale:** `bcrypt` (native) and `argon2` require native compilation (node-gyp), which breaks on some Windows CI environments and ARM images. `bcryptjs` is a drop-in pure-JS replacement that runs everywhere without build tools. Work factor `10` provides ~100ms hashing time, adequate for registration/login flows.

**Trade-off:** Slightly slower than native bcrypt (pure JS vs native). For a cricket fan app with low auth frequency, this is not a concern.

---

## ADR-009: Zod Validation at API Boundaries Only

**Decision:** Use Zod to parse request bodies at every POST endpoint. No runtime validation inside services or repositories.

**Rationale:** Services receive already-validated data from route handlers. Adding Zod to service layer creates double-validation noise and couples business logic to HTTP input shapes. Trust internal types; validate at the boundary.

---

## ADR-010: ts-jest for Unit Tests (not Vitest)

**Decision:** Use `ts-jest` with Jest rather than Vitest.

**Rationale:** At the time of project setup, Vitest required ES module support and had friction with certain CommonJS dependencies in the Node.js backend. `ts-jest` with the `ts-jest/presets/default` preset provides stable TypeScript compilation for backend tests with minimal configuration.

**Trade-off:** Slower than Vitest's native ESM execution. For this project's test suite size (40 unit tests), the difference is negligible.
