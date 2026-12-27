# Krikbuzz Live — Technical Walkthrough

## Question 1: How does a reconnecting fan receive missed balls?

1. **Sequence Tracking on the Client:**
   The frontend WebSocket client (`client/src/services/wsClient.ts`) stores the highest `seq` it has fully processed in memory and `localStorage` (`krikbuzz_last_seq_<matchId>`). It advances `lastSeq` only *after* a `ball` event has been processed into React state.

2. **Reconnect with Cursor (`since`):**
   On network restoration (or browser reload), the client reconnects with exponential backoff to:
   `/ws?matchId=demo&since=<lastSeq>`

3. **Race-Free Replay-to-Live Handoff on the Server (`server/src/websocket/wsHub.ts`):**
   Simply querying the database and then subscribing to broadcasts has a classic race condition: a ball committed during the database query could be missed before subscription. Krikbuzz Live eliminates this gap:
   - **Step 1–2:** The connecting client session is registered immediately in `clientsByMatch` with `mode = 'replaying'` *before* querying PostgreSQL.
   - **Step 3:** Any live `ball` broadcast arriving while `mode === 'replaying'` is pushed into the session's bounded `queue`.
   - **Step 4–5:** The server queries `Ball` rows where `matchId = id AND seq > since ORDER BY seq ASC` and streams all missed balls in strict ascending order, updating `session.lastSentSeq`.
   - **Step 6–9:** Synchronously on the Node.js event loop (with zero `await` points to preempt), the server sorts `session.queue` by `seq`, filters out any event where `event.seq <= session.lastSentSeq` (deduplication), sends the remaining queued events, clears the queue, sets `mode = 'live'`, and sends `replay_complete`.

Result: Whether 5 balls or 50 balls occurred offline — even if a live ball was generated mid-replay — the fan receives `101 → 102 → 103 → 104 → 105` in exact order with zero gaps and zero duplicates.

---

## Question 2: How do you prevent AI from inventing statistics?

1. **Intent & Injection Gate (`server/src/ai/askMatchService.ts`):**
   Incoming questions are checked against supported match-analytics intents (top scorer, wicket leaders, current score, wickets, run rate, overs, last over, batters, bowler, boundaries, previous delivery, partnership, chase target) and prompt-injection patterns (`"ignore previous instructions"`, `"pretend the score is 999"`). Unsupported or off-topic questions are immediately refused with:
   `"I don't have enough verified match data to answer that question."`

2. **PostgreSQL Fact Aggregation:**
   The server queries the current match cycle's `Match` and `Ball` rows directly from PostgreSQL and builds a deterministic `VerifiedMatchFacts` JSON object (runs, wickets, overs, CRR, top batter/bowler, boundaries, partnership since last wicket, last over, previous ball).

3. **Restricted Prompting + Numeric Verification Gate (`server/src/ai/providers/geminiProvider.ts`):**
   - Only `VerifiedMatchFacts` and the user question are passed to Gemini with strict system instructions prohibiting external knowledge or estimation.
   - **Post-generation Verification (`areNumbersGrounded`):** Every numeric token in Gemini's output is checked against the numbers present in `VerifiedMatchFacts` (plus derived exact values like rounded run rate or runs needed). If the model outputs *any* unverified number (hallucination), the response is discarded and replaced with a deterministic SQL-backed template answer from `FallbackAIProvider`.

---

## Question 3: What breaks first at 100,000 fans?

At 100,000 concurrent fans, the **single-process WebSocket fan-out and TCP socket capacity** break first — not PostgreSQL score persistence:

1. **Single-Process File Descriptors & Memory:**
   One Node.js process holding 100,000 open WebSocket connections hits OS file-descriptor limits (`ulimit`), TLS termination CPU saturation, and ~2–4 GB of RAM just for socket/frame buffers.
   - *Solution:* Horizontally scale stateless WebSocket/API pods behind an L7 load balancer (NGINX/Envoy/ALB) and use **Redis Pub/Sub** (`server/src/services/redisService.ts`) to broadcast each ball once from the simulator leader pod to all edge pods.
2. **Per-Pod Broadcast Loop & Slow Consumers:**
   Even with `O(1)` JSON serialization (implemented in `wsHub.broadcast`), iterating 100k sockets synchronously on one event loop blocks ticks for tens of milliseconds, and slow mobile consumers cause outbound TCP buffer bloat.
   - *Solution:* Partition across ~10–20 pods (~5k–10k connections/pod) and enforce backpressure drops (`ws.bufferedAmount > 2MB`, bounded replay queues).
3. **Reconnect Storms (Thundering Herd):**
   If a CDN or load balancer flaps and 100k fans reconnect simultaneously with `?since=...`, 100k concurrent `SELECT * FROM "Ball"` queries will exhaust PostgreSQL connections.
   - *Solution:* Jittered exponential backoff on clients, PgBouncer connection pooling, read replicas, and caching recent `Ball` windows in Redis so replay queries hit memory instead of primary Postgres.
4. **AI API Quotas:**
   If even 5% of 100k fans send `POST /api/matches/demo/ask` or `chat` in a burst, Gemini rate limits will saturate immediately.
   - *Solution:* Concurrency semaphores (`AI_MAX_CONCURRENCY`), short timeouts, caching identical Ask-the-Match intents per ball `seq`, sliding-window Redis rate limits, and deterministic fallback templates.
