# Krikbuzz Live — WebSocket Protocol

## Connection

```
ws://localhost:4000/ws?matchId=<id>&since=<seq>
```

- `matchId`: Match to subscribe to (e.g. `demo`)
- `since`: Last received sequence number (0 for new clients)

---

## Message Types

### connection
```json
{ "type": "connection", "status": "replaying|live", "seq": 100 }
```

### ball
```json
{
  "type": "ball",
  "seq": 101,
  "ball": { "id": "...", "seq": 101, "overNumber": 4, "ballNumber": 2, ... }
}
```

### commentary
```json
{ "type": "commentary", "seq": 101, "commentary": "Four runs!" }
```
Sent after async AI generation, may arrive 1-3 seconds after the ball.

### chat
```json
{ "type": "chat", "message": { "id": "...", "userName": "Rahul", "text": "Great shot!", ... } }
```

---

## Reconnect & Replay

1. Client disconnects at `seq=100`
2. Balls 101–104 generated while disconnected
3. Client reconnects: `/ws?matchId=demo&since=100`
4. Server immediately registers client in `replaying` state
5. Server queries DB for `seq > 100` → gets 101,102,103,104
6. Server sends 101,102,103,104 in order
7. Any live balls generated concurrently are queued
8. After replay, queued balls (105+) are flushed (deduplicated at boundary)
9. Client receives: `connection:live`, then continues receiving live balls

**Race condition safety**: The client is registered as `replaying` BEFORE the DB query. Any ball broadcast between registration and replay completion is queued in memory, not lost.

---

## Client Duplicate Protection

Track `lastSeq`. If a ball's seq is already in `seenSeqs`, discard it.

## Gap Detection

If client receives `seq=103` but expected `seq=102`, it detects the gap and can request:
```
GET /api/matches/demo/balls?since=101
```
to fill the gap.

---

## Redis Architecture

With multiple backend instances:
1. Simulator publishes to Redis channel `match:demo:balls`
2. All backend instances subscribe to this channel
3. Each instance fans out to its local WS clients

Without Redis: single-instance in-memory fanout.
