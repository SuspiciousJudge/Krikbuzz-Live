# Krikbuzz Live — API Reference

Base URL: `http://localhost:4000`

## Authentication

Most endpoints require a Bearer JWT token:
```
Authorization: Bearer <token>
```

---

## Health

### GET /api/health
No auth required.

**Response:**
```json
{ "status": "ok" }
```

---

## Auth

### POST /api/auth/signup
**Request:**
```json
{ "email": "rahul@example.com", "password": "password123", "name": "Rahul" }
```
**Response (201):**
```json
{ "token": "...", "user": { "id": "...", "email": "...", "name": "Rahul", "role": "fan" } }
```
**Errors:** 400 (validation), 409 (email taken)

---

### POST /api/auth/login
**Request:**
```json
{ "email": "rahul@example.com", "password": "password123" }
```
**Response (200):**
```json
{ "token": "...", "user": { "id": "...", "email": "...", "name": "Rahul", "role": "fan" } }
```
**Errors:** 401 (invalid credentials)

---

## Matches

### GET /api/matches
**Response:**
```json
[{ "id": "demo", "name": "India vs Australia", "status": "LIVE", "currentInnings": 1, "currentScore": 42, "currentWickets": 1, "currentOver": 5.2 }]
```

### GET /api/matches/:id
Full match details including runRate.

### GET /api/matches/:id/balls?since=<seq>
Returns all balls with seq > since, sorted ascending.
```json
{ "balls": [{ "seq": 26, "innings": 1, "overNumber": 4, "ballNumber": 2, ... }] }
```

### POST /api/matches/:id/simulate (Admin only)
Generates one ball immediately.
```json
{ "ball": { ... } }
```

---

## Predictions

### POST /api/matches/:id/predictions (Auth required)
**Request:**
```json
{ "innings": 1, "over": 7, "bucket": "6-10" }
```
**Response (201):** Prediction object
**Errors:** 409 (duplicate or locked)

### GET /api/matches/:id/leaderboard
```json
[{ "rank": 1, "userId": "...", "name": "Rahul", "points": 40 }]
```

---

## Chat

### GET /api/matches/:id/chat
Returns last 100 allowed messages.

### POST /api/matches/:id/chat (Auth required)
**Request:** `{ "text": "What a shot!" }`
**Response (201):** ChatMessage
**Errors:** 422 (moderated), 429 (rate limit)

---

## AI

### POST /api/matches/:id/ask
**Request:** `{ "question": "Who is the top scorer?" }`
**Response:** `{ "answer": "Demo Batter A is the top scorer with 37 runs." }`

---

## Error Format
All errors:
```json
{ "error": "message" }
```

Status codes: 400, 401, 403, 404, 409, 422, 429, 500
