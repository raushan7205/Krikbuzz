# Krikbuzz Live — System Architecture & Scaling Blueprint

## 1. High-Level Architecture

```text
                       ┌──────────────────────────┐
                       │   React + Vite Client    │
                       │  (TanStack Query + /ws)  │
                       └─────────────┬────────────┘
                                     │ HTTPS + WSS (/ws?matchId=demo&since=N)
                                     ▼
                       ┌──────────────────────────┐
                       │   Load Balancer / Edge   │
                       │ (Sticky/WS Upgrade Ready)│
                       └─────────────┬────────────┘
                                     │
            ┌────────────────────────┴────────────────────────┐
            ▼                                                 ▼
┌───────────────────────┐                         ┌───────────────────────┐
│  Node.js API Pod #1   │◄── Redis Pub/Sub ──────►│  Node.js API Pod #2   │
│  Express + wsHub      │   krikbuzz:match:*      │  Express + wsHub      │
│  Leader Simulator     │   Rate Limit + Leader   │  Standby Simulator    │
└───────────┬───────────┘                         └───────────┬───────────┘
            │                                                 │
            ├───────────────────────┬─────────────────────────┘
            ▼                       ▼
┌───────────────────────┐   ┌───────────────────────────┐
│  PostgreSQL (Source   │   │   Async AI Worker Queue   │
│  of Truth + Outbox)   │   │   (Gemini API + Fallback) │
└───────────────────────┘   └───────────────────────────┘
```

## 2. Core Design Pillars

1. **PostgreSQL as Source of Truth + Transactional Outbox**
   - Every delivery is persisted inside a `Match` row-locked transaction (`SELECT ... FOR UPDATE`), incrementing `lastSeq`, inserting `Ball`, scoring completed-over `Prediction`s, and creating an `OutboxEvent` atomically.
   - Broadcasts occur immediately post-commit; a periodic outbox sweeper guarantees zero lost events if a process restarts between commit and publish.
2. **Non-Blocking AI Pipeline**
   - Ball broadcast never waits for Gemini.
   - Commentary is dispatched asynchronously (`setImmediate` + concurrency semaphore + abort timeout) and emits a separate `commentary` WebSocket frame.
3. **Race-Free Replay-to-Live WebSocket Handoff**
   - Connecting clients register in `replaying` mode *before* querying missed balls (`seq > since`), buffering live broadcasts during replay, merging and deduplicating by `seq`, and transitioning atomically to `live` mode.

## 3. Scaling Toward 100,000 Concurrent Fans

| Layer | Bottleneck at 100k | Implemented / Recommended Strategy |
|---|---|---|
| **WebSocket Connections** | Single Node process file descriptors, memory (~100k sockets × ~20–40 KB ≈ 2–4 GB), and event loop serialization | Horizontal pod scaling behind L7 WS-capable load balancer (NGINX / Envoy / ALB) with `REDIS_URL` Pub/Sub fan-out and single-stringify per pod (`wsHub.broadcast`). |
| **Simulator Duplication** | Multiple pods running demo loops simultaneously | Redis distributed leader lock (`SET krikbuzz:simulator:leader <id> PX 8000 NX`) ensures only 1 leader pod generates deliveries. |
| **Database Load** | 1 query per fan on broadcast or heavy `Ask` reads | Zero DB queries per connected fan during live broadcasts. Indexed `(matchId, seq)` replay queries; at 100k, add PgBouncer connection pooling + read replicas for `/balls` and `/scorecard` + Redis cache for hot ball replay windows. |
| **Backpressure & Slow Clients** | Slow mobile clients causing outbound buffer bloat | `wsHub` monitors `ws.bufferedAmount > 2MB` and caps replay queue at 500 events, closing stalled sockets cleanly so clients reconnect with `since=lastSeq`. |
| **AI Throughput** | Gemini RPM/TPM limits under 100k fan Q&A | Concurrency semaphore (`AI_MAX_CONCURRENCY`), strict timeouts (`AI_TIMEOUT_MS`), response caching on identical match-state questions, and deterministic SQL-template fallbacks. |
| **Rate Limiting** | Local memory counters drift across pods | Redis sliding-window sorted set (`ZREMRANGEBYSCORE` + `ZCARD` + `ZADD`) enforces `5 msg / 10s` globally across all pods. |
