# Krikbuzz Live — Evaluator Walkthrough

## Q1: How does a reconnecting fan get missed balls?

**Flow:**
```
lastSeq = 100
  ↓
Client disconnects
  ↓
Balls 101–104 generated and persisted in DB
  ↓
Client reconnects → /ws?matchId=demo&since=100
  ↓
Server: register client in REPLAYING state (critical: happens BEFORE DB query)
  ↓
Server queries: SELECT * FROM Ball WHERE matchId='demo' AND seq > 100 ORDER BY seq ASC
  ↓
Returns [101, 102, 103, 104]
  ↓
Server sends 101 → 102 → 103 → 104 to client
  ↓
Any ball generated during replay (e.g. 105) is queued in client.queue[]
  ↓
After replay finishes: flush queue, skipping any seq ≤ 104
  ↓
Client receives: 105, 106, ... (live mode)
```

**Race condition prevention:**
The key insight is registering the client in `replaying=true` state BEFORE making the DB query. This means any new ball broadcast after registration but before the DB query is captured in `client.queue`. After replay, we flush the queue while deduplicating at the boundary (skip anything already replayed).

This guarantees: no ball is lost and no ball is duplicated.

---

## Q2: How do you stop the AI from inventing stats?

**Architecture:**
```
User question
  ↓
buildMatchContext(matchId) — queries database
  ↓
Returns verified facts only:
  - currentScore, currentWickets, overs
  - topScorer (from aggregating Ball.runsBat)
  - topBowler (from counting Ball.wicket=true)
  - lastOver runs
  - recentBalls
  ↓
AI receives ONLY this structured context
  ↓
Prompt: "Answer using ONLY the provided context. If data unavailable, say so."
  ↓
AI generates grounded answer
```

**Key rules:**
- Database is the single source of truth
- LLM cannot access external information
- If a question requires data not in context (e.g. career statistics), AI is instructed to refuse: "I don't have enough information in the match data to answer that."
- Mock provider implements deterministic keyword-based answering for development

---

## Q3: What breaks first at 100,000 fans?

**Current architecture handles ~1,000 concurrent WebSocket connections comfortably on a single Node.js instance.**

At 100,000:

| Bottleneck | Description | Solution |
|---|---|---|
| WebSocket connections | Each connection uses ~40KB memory. 100K = 4GB | Horizontal scaling + load balancer |
| Redis Pub/Sub fanout | Redis publishes once, all instances fan out locally | Redis Streams for better backpressure |
| Network bandwidth | Each ball ~1KB × 100K = 100MB/burst | Compression (permessage-deflate) |
| Load balancer | Must be connection-aware (sticky for WS) | HAProxy/nginx with WS support |
| Chat traffic | 100K users × 5 msg/10s = 50K msg/s | Separate chat service, Redis Streams |
| DB writes | Each ball write + commentary update | PgBouncer connection pooling |

**Scaling plan:**
```
                 CDN (static assets)
                        ↓
              Load Balancer (connection-aware)
               ↙              ↘
    WS Instance A        WS Instance B ... N
         ↓                    ↓
         └────────────────────┘
                   ↓
              Redis Pub/Sub
                   ↓
            Dedicated Simulator
                   ↓
              PostgreSQL + replicas
```

**Additional improvements:**
- Separate WebSocket gateway from API
- Redis Streams instead of Pub/Sub (backpressure, replay)
- Read replicas for DB
- Event streaming for chat
- Batched DB writes for commentary
- CDN for static frontend assets
