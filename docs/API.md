# Krikbuzz Live — API & WebSocket Reference

Base URL (local): `http://localhost:5000`  
WebSocket URL (local): `ws://localhost:5000/ws?matchId=demo&since=0`

## REST Endpoints

### Health
- `GET /api/health` → `200 OK` `{ "status": "ok" }`

### Authentication
- `POST /api/auth/signup`
  - Body: `{ "name": "Shiven", "email": "fan@example.com", "password": "password123" }`
  - Response `201`: `{ "token": "...", "user": { "id", "name", "email", "role": "fan" } }`
  - Errors: `400` validation error, `409` duplicate email.
- `POST /api/auth/login`
  - Body: `{ "email": "fan@example.com", "password": "password123" }`
  - Response `200`: `{ "token": "...", "user": { "id", "name", "email", "role" } }`
  - Errors: `401` invalid credentials.
- `GET /api/auth/me` (Bearer token required)
  - Response `200`: `{ "user": { "id", "name", "email", "role" } }`

### Matches & Scoreboard
- `GET /api/matches` → `{ "matches": [...] }`
- `GET /api/matches/:id` → `{ "match": { ...match, "overs", "runRate", "inningsSummaries" } }`
- `GET /api/matches/:id/scorecard` → `{ "scorecard": { "innings1", "innings2" } }`
- `GET /api/matches/:id/balls?since=0` → `{ "balls": [...] }` (ascending `seq` where `seq > since`)

### Predictions & Leaderboard
- `GET /api/matches/:id/leaderboard` → `{ "leaderboard": [{ "rank", "userId", "name", "totalPoints", "correctPredictions", "totalPredictions", "accuracy" }] }`
- `GET /api/matches/:id/predictions` (Auth required) → `{ "predictions": [...] }`
- `POST /api/matches/:id/predictions` (Auth required)
  - Body: `{ "innings": 1, "over": 13, "bucket": "6-10" }` (`bucket` in `0-5`, `6-10`, `11+`)
  - Response `201`: `{ "prediction": {...} }`
  - Errors: `400` invalid bucket/over, `409` over already started or duplicate prediction.

### Fan Chat & AI Moderation
- `GET /api/matches/:id/chat?limit=50` → `{ "messages": [...] }`
- `POST /api/matches/:id/chat` (Auth required)
  - Body: `{ "text": "What a fantastic six!" }`
  - Response `201`: `{ "message": { "id", "matchId", "userId", "userName", "text", "createdAt" } }`
  - Errors: `422` abusive/blocked by AI moderation, `429` rate limit (>5 messages in 10 seconds).

### Ask the Match (Database-Grounded AI)
- `POST /api/matches/:id/ask`
  - Body: `{ "question": "Who is the top scorer?" }`
  - Response `200`: `{ "answer": "..." }`

### Admin Operations
- `POST /api/matches/:id/simulate` (Admin Bearer token required)
  - Body: `{ "count": 1 }` (1..12)
  - Response `200`: `{ "simulated": 1, "lastBall": {...}, "balls": [...] }`
  - Errors: `403` for non-admin fan accounts.
- `GET /api/admin/status` (Admin Bearer token required)
  - Response `200`: simulator status, WebSocket client counts, Redis/AI flags, entity counts, recent balls.

## WebSocket Events (`/ws?matchId=demo&since=N`)

- `ball`: New or replayed delivery with `seq`, `over`, `ball`, `batsman`, `bowler`, runs, `isLegal`, `deliveryType`, `commentary`, `matchScore`.
- `replay_complete`: Sent once missed balls and queued handoff events finish (`{ type: "replay_complete", matchId, lastSeq }`).
- `commentary`: Async commentary update (`{ type: "commentary", seq, matchId, commentary, isAiGenerated }`).
- `chat`: Real-time moderated chat message.
- `leaderboard`: Emitted when a completed over updates prediction scores.
- `innings_summary`: Emitted when an innings concludes with AI summary & highlights.
