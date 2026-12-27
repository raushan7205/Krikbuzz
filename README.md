# Krikbuzz Live — Real-Time Cricket Match Centre with AI

A production-quality full-stack cricket platform featuring an autonomous T20 live match simulator, native WebSocket streaming at `/ws` with race-free reconnect replay, over-by-over fan predictions and leaderboard, AI-moderated fan chat, and database-grounded AI match Q&A.

---

## 1. Project Overview

Krikbuzz Live is built around an always-running demo match (`matchId = demo`) that generates realistic cricket deliveries every ~2.5 seconds, persists every event to PostgreSQL using a transactional outbox, streams updates in real time over native WebSockets, and enriches deliveries asynchronously with AI commentary.

## 2. Features

- **Autonomous Cricket Match Engine:** Legal/illegal delivery rules (wides, no-balls, byes, leg byes, wickets), cricket overs notation (`12.3`), run rate (`totalRuns / legalBalls * 6`), 20-over innings transitions, and continuous multi-cycle simulation with monotonic `seq`.
- **Zero-Gap WebSocket Replay (`/ws`):** Disconnected clients reconnect with `?matchId=demo&since=LAST_SEQ` and receive every missed ball in exact ascending order via a race-free replay-to-live handoff.
- **Over Predictions & Live Leaderboard:** Transaction-locked prediction submission (`0-5`, `6-10`, `11+`) before an over starts, automatic scoring (`10` exact, `3` adjacent, `0` miss) upon over completion, and instant leaderboard updates.
- **AI-Moderated Fan Chat:** Persistent real-time chat with sliding-window rate limiting (`5 messages / 10 seconds` -> HTTP `429`) and pre-persistence AI moderation (HTTP `422` on abusive content; blocked messages never broadcast).
- **AI Features (Gemini + Deterministic Fallback):**
  - Asynchronous non-blocking ball-by-ball commentary (`commentary` event).
  - Database-grounded **Ask the Match** with numeric hallucination guards and safe refusals.
  - Automated **Innings Summary** upon innings completion.
- **Admin Console:** Role-verified backend endpoints for simulator telemetry and manual ball triggers.

## 3. Technology Stack

- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS v4, React Router, TanStack Query, Lucide React, Native WebSocket client.
- **Backend:** Node.js, Express.js, TypeScript, PostgreSQL, Prisma ORM, `ws`, JWT (`jsonwebtoken`), `bcryptjs`, Zod, Helmet, CORS.
- **AI:** Google Gemini API (`GEMINI_API_KEY`) behind a swappable `AIProvider` interface with deterministic fallback.
- **Scaling (Optional):** Redis Pub/Sub, distributed sliding-window rate limiting, and simulator leader election (`ioredis`).

## 4. Architecture Overview

```text
React + Vite Client  <── HTTPS + WSS (/ws?matchId=demo&since=N) ──>  Express + wsHub
                                                                          │
                                     ┌────────────────────────────────────┼────────────────────┐
                                     ▼                                    ▼                    ▼
                           PostgreSQL (Prisma)                     Redis (Optional)      Gemini AI Queue
                     Match / Ball / Outbox / Chat              Pub/Sub + Rate Limit     (Async + Grounded)
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full scaling blueprint.

## 5. Database Schema

Managed via Prisma (`server/prisma/schema.prisma`):
- `User` (`id`, `name`, `email` unique, `passwordHash`, `role`: `fan | admin`)
- `Match` (`id`, `status`, `teamA`, `teamB`, `battingTeam`, `bowlingTeam`, `cycle`, `currentInnings`, `currentOver`, `currentBall`, `totalRuns`, `totalWickets`, `legalBalls`, `lastSeq`)
- `Player` (22 seeded players across Mumbai Mavericks & Bengaluru Blasters)
- `Ball` (`matchId`, `cycle`, `seq` unique per match, `innings`, `over`, `ball`, `batsman`, `bowler`, `batterRuns`, `extras`, `totalRuns`, `wickets`, `isLegal`, `deliveryType`, `commentary`)
- `Prediction` (`userId`, `matchId`, `cycle`, `innings`, `over` unique composite, `bucket`, `points`, `status`)
- `ChatMessage` (`userId`, `matchId`, `text`, `createdAt`)
- `OutboxEvent` (`matchId`, `seq`, `eventType`, `payload`, `publishedAt`)
- `InningsSummary` (`matchId`, `cycle`, `innings`, `highlights`, `summary`)

## 6. API Documentation

Full endpoint documentation is available in [docs/API.md](docs/API.md).

## 7. WebSocket Behavior & Reconnect Replay

- Endpoint: `ws://localhost:5000/ws?matchId=demo&since=0` (`wss://` automatically in production HTTPS).
- Client persists `lastSeq` in `localStorage` only after processing each ball.
- Server registers the client in `replaying` mode immediately before querying `Ball` rows where `seq > since`, queues live broadcasts during the DB query, deduplicates and drains queued events synchronously, and switches atomically to `live` mode before sending `replay_complete`.

## 8. Prediction Calculation

- Predictions are locked inside a `SELECT ... FOR UPDATE` transaction on `Match` as soon as the first delivery of the target over occurs.
- Buckets: `0-5`, `6-10`, `11+` based on total runs (including extras) across the 6 legal deliveries of that over.
- Points: Exact = `10`, Adjacent = `3`, Non-adjacent = `0`.

## 9. AI Implementation

- **Commentary:** Asynchronous background task (`enqueueBallCommentary`) updates PostgreSQL and broadcasts a separate `commentary` WebSocket message so live ball delivery is never blocked.
- **Ask the Match:** Queries PostgreSQL for `VerifiedMatchFacts`, restricts Gemini to that JSON payload, verifies every number in the AI output against the verified facts, and refuses unsupported or prompt-injection questions.
- **Fallback:** When `GEMINI_API_KEY` is omitted or unavailable, the app operates smoothly using `FallbackAIProvider`.

## 10. Environment Setup

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Key variables:
- `DATABASE_URL` — PostgreSQL connection string (or set `USE_EMBEDDED_POSTGRES=true` for local zero-install Postgres).
- `JWT_SECRET` — Strong secret for signing JWTs.
- `GEMINI_API_KEY` — Optional locally; required for live Gemini AI responses.
- `REDIS_URL` — Optional; enables multi-instance Pub/Sub, distributed rate limiting, and leader election.
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` — Seeded administrator credentials.

## 11. Installation & Running Locally

```bash
# Install dependencies
npm --prefix server install
npm --prefix client install

# Generate Prisma client, apply migrations, and seed demo match + admin
npm --prefix server run db:generate
npm --prefix server run db:migrate
npm --prefix server run db:seed

# Run both backend (:5000) and frontend (:5173)
npm run dev
```

*(If you do not have a system PostgreSQL service installed locally, set `USE_EMBEDDED_POSTGRES=true` in `.env` and run `npx --prefix server tsx server/src/database/bootstrapLocalDb.ts` once to initialize, migrate, and seed.)*

## 12. Testing

```bash
# Run automated backend, WebSocket, prediction, chat & AI tests
npm test

# Run 50-simultaneous-client WebSocket load test
npm run test:load
```

## 13. Deployment

- **Backend (Render / Railway / Docker):** Ready with [render.yaml](render.yaml), [railway.toml](railway.toml), and [server/Dockerfile](server/Dockerfile). Attach managed PostgreSQL (and optional Redis), set `USE_EMBEDDED_POSTGRES=false`, `DATABASE_URL`, `JWT_SECRET`, `CLIENT_ORIGIN`, `GEMINI_API_KEY`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`.
- **Frontend (Vercel):** Deploy `client/` (includes [client/vercel.json](client/vercel.json) SPA rewrites) with `VITE_API_URL=https://<api-domain>` and `VITE_WS_URL=wss://<api-domain>/ws`.
- **Full Step-by-Step Guide:** See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## 14. Technical Walkthrough

See [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md) for detailed answers on reconnect replay, anti-hallucination AI grounding, and scaling to 100,000 fans.

## 15. Known Limitations

- Single-instance fallback rate limiting uses in-memory sliding windows unless `REDIS_URL` is provided.
- Live Gemini AI features require a valid `GEMINI_API_KEY`; without one, deterministic cricket commentary, moderation, and SQL-backed Q&A templates run automatically.
