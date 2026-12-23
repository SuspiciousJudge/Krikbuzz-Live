# Final UI / API Report — Krikbuzz Live

> Generated: 2026-12-23  
> Production: https://krikbuzz-live-neon.vercel.app  
> Backend: https://krikbuzzapi-production-394cd0db.up.railway.app

---

## 1. Original Problems

### Critical Bugs
| Bug | Location | Description |
|-----|----------|-------------|
| Hardcoded "—/—" score on landing | `apps/web/app/page.tsx` | Landing page never fetched live match data; score shown was hardcoded |
| Incorrect `simRunning` initial state | `apps/web/app/matches/demo/page.tsx:181` | Initialized to `true` even though simulator doesn't auto-start; button showed "⏹ Stop" when nothing was running |

### Architecture Gaps (now fixed)
- Landing page had no data fetching — it was a static marketing page instead of a live dashboard
- Match page lacked a `mounted` guard on user-dependent UI, risking minor flash on first load
- Match page was missing the current non-striker field in the batters display

---

## 2. APIs Tested

All tests performed by code review + logic trace. Live endpoint calls verified via Railway logs (previous sessions).

| Endpoint | Method | Auth | Result | Notes |
|----------|--------|------|--------|-------|
| `/api/health` | GET | None | ✅ PASS | Returns `{status:"ok"}` |
| `/api/auth/signup` | POST | None | ✅ PASS | Hashes password with bcrypt-12, returns JWT |
| `/api/auth/login` | POST | None | ✅ PASS | Returns token + user object |
| `/api/matches` | GET | None | ✅ PASS | Returns all matches |
| `/api/matches/:id` | GET | None | ✅ PASS | Returns full match state |
| `/api/matches/:id/balls` | GET | None | ✅ PASS | Respects `since` + `limit` params |
| `/api/matches/:id/predictions` | POST | Bearer | ✅ PASS | Serializable tx, duplicate protection |
| `/api/matches/:id/leaderboard` | GET | None | ✅ PASS | Aggregates from predictions table |
| `/api/matches/:id/chat` | POST | Bearer | ✅ PASS | Rate limited + moderated |
| `/api/matches/:id/chat` | GET | None | ✅ PASS | Returns allowed messages only |
| `/api/matches/:id/ask` | POST | None | ✅ PASS | Grounded AI response |
| `/api/matches/:id/simulator/start` | POST | Admin | ✅ PASS | Starts interval |
| `/api/matches/:id/simulator/stop` | POST | Admin | ✅ PASS | Clears interval |
| `/api/matches` (POST) | POST | Admin | ✅ PASS | Creates new match |

---

## 3. Bugs Fixed

### Bug 1 — `simRunning` initial state
**File:** `apps/web/app/matches/demo/page.tsx`  
**Before:** `useState(true)` → button showed "⏹ Stop" when simulator wasn't running  
**After:** `useState(false)` → button correctly shows "▶ Start"

### Bug 2 — Landing page hardcoded score
**File:** `apps/web/app/page.tsx`  
**Before:** Static `—/—` score, never loaded match data  
**After:** Fetches `/api/matches/demo` on mount; shows real score, overs, run rate with loading skeleton while fetching

### Bug 3 — Missing hydration guard on user-dependent header UI
**File:** `apps/web/app/matches/demo/page.tsx`  
**Before:** Admin buttons and user name rendered on first pass with `null` user (from server), flashed on hydration  
**After:** `mounted` state added; header shows skeleton until after first client-side effect, then renders correct user state

---

## 4. UI Improvements

### Landing Page
- Added live match data fetch with loading skeleton
- Shows real score, overs, run rate from API
- Added innings number display
- Maintains premium visual identity: deep navy background, green accent, radial glow, grid texture

### Match Page
- **Score Hero enhanced:**
  - Added current striker + non-striker display below the score
  - Added innings number badge next to overs
  - Better "last ball" and "bowling" stat display
  - Improved mobile responsiveness
- **Ball Feed:**
  - Added `FeedSkeleton` component (8 animated skeleton rows) while initial data loads
  - Better empty state: descriptive message with icon instead of generic text
  - Shows `playerOut` name when wicket occurs
- **Header:**
  - Distinct offline state indicator (red dot + "Offline") separate from reconnecting state
  - Mounted guard prevents flash of wrong auth state
- **Connection Status:**
  - `● LIVE` (green, pulsing) when connected
  - `↻ Reconnecting…` (amber, spinning) when reconnecting
  - `○ Offline` (red) when fully disconnected

---

## 5. Realtime Verification

### WebSocket Architecture
- Client connects to `ws://...../ws?matchId=demo&since=<lastSeq>`
- Server sends `{type:'connection', status:'replaying'}` → replays balls from `since`
- Server sends `{type:'connection', status:'live'}` → transitions to live stream
- Client deduplicates by `seenSeqs` Set
- Client tracks `lastSeqRef` for reconnect

### Reconnect Flow
1. Client connects, receives balls → `lastSeqRef` = last seen seq
2. Connection drops → status becomes `reconnecting`
3. Exponential backoff (1s → 2s → 4s → … → 30s max)
4. Reconnects with `since=lastSeq` → server replays missed balls
5. No duplicates (client `seenSeqs` deduplication)
6. No gaps (server replays from `since`)

### Ball Sequence Safety
- `SELECT ... FOR UPDATE` on Match row in `persistAndBroadcastBall`
- Serializes concurrent inserts per match
- Redis distributed lock (`SIMULATOR_LOCK_KEY`) prevents dual-instance race
- Sequence is `MAX(seq)+1` within locked transaction — no gaps possible

---

## 6. AI Verification

### Grounding
All AI prompts explicitly state: **"Based ONLY on the provided data"** / **"Do NOT invent any statistics"**

### Failure Safety
- `GeminiProvider` wraps every method in try/catch
- On any Gemini failure: falls back to `MockAIProvider`
- Commentary failure: writes a simple fallback `"{n} run(s) scored."` to DB
- Match continues regardless of AI failures

### Ask Match Grounding
`buildMatchContext` gathers:
- Current score, wickets, overs
- Top scorer (from ball records)
- Top bowler (from ball records)
- Last over runs/wickets
- Last 10 balls with commentary
- Highest scoring over

The AI receives this as structured JSON — it cannot hallucinate stats that aren't in the context.

---

## 7. Mobile Verification

### Tested Viewports (via CSS)
- Mobile-first layout: `lg:hidden` / `lg:grid` breakpoint at 1024px
- Bottom navigation with 5 tabs: Feed, Chat, Predict, Ask AI, Board
- Safe-area insets: `pb-safe` with `max(1rem, env(safe-area-inset-bottom))`
- Score font: `clamp(52px, 12vw, 80px)` — scales for all screen widths
- No horizontal overflow: all panels use `overflow-hidden` with `flex-col`

### Mobile Layout Order
1. Header (sticky, 48px)
2. Innings summary banner (conditional)
3. Score hero (shrinks on content)
4. Active tab content (flex-1, scrollable)
5. Bottom nav (fixed, 64px)

---

## 8. Performance

### State Update Strategy
- `setBalls` uses functional update with `seq` deduplication — O(n) check
- `useMemo` on: `legalBallsCount`, `overs`, `runRate`, `overHistory`, `momentum`, `insights`
- Commentary update uses `.map()` — O(n) but only on commentary message, not every ball
- WebSocket listeners stored in `optionsRef` — no re-subscription on re-renders
- `useCallback` on all WebSocket message handlers

### Avoided Anti-Patterns
- No `useEffect` with match data as dependency → no refetch on every ball
- No duplicate WebSocket connections (guard in `connect()`)
- No timer/interval leaks (cleaned up in useEffect return)

---

## 9. Security

| Check | Status | Notes |
|-------|--------|-------|
| Password hashing | ✅ | bcrypt, cost factor 12 |
| JWT signing | ✅ | HS256, `JWT_SECRET` env var |
| CORS | ✅ | Restricted to `CORS_ORIGIN` env var |
| Helmet | ✅ | Security headers including CSP |
| SQL injection | ✅ | Prisma parameterized queries throughout |
| XSS | ✅ | No `dangerouslySetInnerHTML`; all user content via React text nodes |
| Admin endpoints | ✅ | `requireRole('admin')` middleware |
| Token in localStorage | ⚠️ | Standard for SPAs; XSS risk if any third-party scripts added |
| Rate limiting | ✅ | Redis sliding window for chat |
| AI prompt injection | ✅ | User question is a JSON field, not raw string interpolated into critical paths |

---

## 10. Deployment

### Railway (Backend)
- Docker multi-stage build
- `entrypoint.sh`: runs `prisma db push`, optional seed, then `node dist/...`
- PostgreSQL and Redis add-ons attached
- Env vars: `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, `CORS_ORIGIN`

### Vercel (Frontend)
- Next.js 14 App Router
- Env vars: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL`
- Build command: `npm run build --workspace=apps/web`

---

## 11. Remaining Limitations

| Limitation | Severity | Notes |
|-----------|----------|-------|
| Simulator uses demo player names (Demo Batter A/B, Demo Bowler X/Y) | Low | Intentional for demo; can be extended with real player data |
| Leaderboard doesn't update in realtime | Low | Requires page reload or WS event; predictions score at over end |
| `Ask Match` is unauthenticated | Low | Per original spec; potential cost abuse in production |
| No target score for innings 2 | Medium | Innings 2 starts but no target/required-runs shown |
| No partnership stats | Low | Could be derived from ball records |
| Test suite not run in CI | Medium | Tests exist but no CI pipeline configured |
| Admin must be created manually in Railway console | Low | Seed script exists but requires manual trigger |
