# Krikbuzz Live — Production Deployment Guide

This guide explains how to deploy **Krikbuzz Live** to production with:
- **Managed PostgreSQL** (Render Postgres, Railway Postgres, Neon, or Supabase)
- **Persistent Node.js + WebSocket Backend** (Render, Railway, or Docker)
- **Static + SPA Frontend** (Vercel)
- **Optional Redis** (Upstash, Render Key Value, or Railway Redis) for multi-instance Pub/Sub & distributed rate limiting

> **Important:** Do **not** deploy the backend to serverless functions (such as Vercel Serverless Functions). The backend runs an autonomous live simulator loop and persistent WebSocket connections at `/ws`, which require a long-running Node.js server.

---

## Step 1: Provision PostgreSQL (Required)

Create a PostgreSQL 15+ database and copy its connection string:

```text
postgresql://USER:PASSWORD@HOST:5432/krikbuzz_live?sslmode=require
```

*(If using Neon or Supabase with a connection pooler, use the direct/session connection string for `prisma migrate deploy`, or configure `DATABASE_URL` accordingly.)*

---

## Step 2: Obtain Optional Keys

1. **Google Gemini API Key (`GEMINI_API_KEY`):**
   - Create an API key in Google AI Studio.
   - Without `GEMINI_API_KEY`, the platform runs safely using the deterministic fallback provider, while setting `GEMINI_API_KEY` enables live Gemini commentary, chat moderation, Ask the Match, and innings summaries.
2. **Redis URL (`REDIS_URL`, Optional):**
   - Needed only if you scale the backend horizontally beyond 1 instance (enables Redis Pub/Sub event fan-out, global sliding-window chat rate limits, and simulator leader election).

---

## Step 3: Deploy the Backend (Choose Render, Railway, or Docker)

### Option A: Deploy to Render (Recommended — Blueprint Ready)

1. Push this repository to GitHub/GitLab (ensure `.env` and `.pgdata/` are ignored — already configured in `.gitignore`).
2. In Render Dashboard, click **New → Blueprint** and select your repository. Render detects [`render.yaml`](../render.yaml).
3. Or create a **New Web Service** manually:
   - **Root Directory:** `server`
   - **Build Command:** `npm install --include=dev && npx prisma generate && npm run build`
   - **Start Command:** `npm run start:prod` *(runs `prisma migrate deploy && npm run db:seed && node dist/index.js`)*
   - **Health Check Path:** `/api/health`
4. Configure Environment Variables on the Render service:

| Variable | Example / Value | Required |
|---|---|---|
| `NODE_ENV` | `production` | Yes |
| `PORT` | `5000` (or Render default) | Yes |
| `USE_EMBEDDED_POSTGRES` | `false` | Yes |
| `DATABASE_URL` | `postgresql://...` | Yes |
| `JWT_SECRET` | Strong 32+ char random string | Yes |
| `CLIENT_ORIGIN` | `https://your-app.vercel.app` | Yes |
| `ADMIN_NAME` | `Match Admin` | Yes |
| `ADMIN_EMAIL` | `admin@yourdomain.com` | Yes |
| `ADMIN_PASSWORD` | Strong admin password | Yes |
| `SIMULATOR_ENABLED` | `true` | Yes |
| `SIMULATOR_INTERVAL_MS` | `2500` | Yes |
| `GEMINI_API_KEY` | Your Gemini API key | Recommended |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Optional |
| `REDIS_URL` | `rediss://...` | Optional |

5. Deploy and verify `https://<your-api-domain>/api/health` returns `{"status":"ok"}`.

### Option B: Deploy to Railway

1. Create a new Railway project and add a **PostgreSQL** service (and optionally **Redis**).
2. Add a service connected to your GitHub repo (`railway.toml` at repo root configures `server/Dockerfile`, `/api/health` check, and `npm run start:prod`).
3. Set the same environment variables as above (linking `DATABASE_URL=${{Postgres.DATABASE_URL}}`).
4. Generate a public domain in Railway Networking settings (note Railway terminates TLS and proxies `wss://` automatically).

### Option C: Self-Hosted Docker

From `server/`:

```bash
docker build -t krikbuzz-live-api .
docker run -d \
  -p 5000:5000 \
  -e NODE_ENV=production \
  -e USE_EMBEDDED_POSTGRES=false \
  -e DATABASE_URL="postgresql://user:pass@host:5432/krikbuzz_live" \
  -e JWT_SECRET="replace-with-strong-secret" \
  -e CLIENT_ORIGIN="https://your-frontend-domain.com" \
  -e ADMIN_EMAIL="admin@yourdomain.com" \
  -e ADMIN_PASSWORD="StrongAdminPassword!" \
  -e GEMINI_API_KEY="your-key" \
  --name krikbuzz-api \
  krikbuzz-live-api
```

If fronting with NGINX, enable WebSocket upgrade headers on `/ws`:

```nginx
location /ws {
    proxy_pass http://127.0.0.1:5000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_read_timeout 3600s;
}
```

---

## Step 4: Deploy the Frontend on Vercel

1. In Vercel, click **Add New → Project** and import your Git repository.
2. Set **Root Directory** to `client`.
3. Confirm Build Settings (auto-detected by Vite):
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Add Environment Variables in Vercel:
   - `VITE_API_URL` = `https://<your-backend-domain>` *(no trailing slash)*
   - `VITE_WS_URL` = `wss://<your-backend-domain>/ws` *(must use `wss://` in HTTPS production)*
5. Deploy. `client/vercel.json` handles SPA fallback rewrites so routes like `/match/demo`, `/login`, and `/admin` work on refresh.
6. **Update Backend `CLIENT_ORIGIN`:** Copy your final Vercel URL (e.g. `https://krikbuzz-live.vercel.app`) into the backend's `CLIENT_ORIGIN` env var (comma-separated if multiple origins) and restart/redeploy the backend so CORS permits browser requests.

---

## Step 5: Post-Deployment Verification Checklist

Run these checks once both frontend and backend are live:

1. **API Health:**
   ```bash
   curl https://<your-backend-domain>/api/health
   # Expected: {"status":"ok"}
   ```
2. **Demo Match & Auto-Simulator:**
   ```bash
   curl https://<your-backend-domain>/api/matches/demo
   # Wait 3 seconds and run again — lastSeq and score should advance automatically.
   ```
3. **WebSocket (`wss://`) & Reconnect Replay:**
   - Open `https://<your-vercel-domain>/match/demo`.
   - Confirm the status pill displays **LIVE STREAM** and balls arrive every ~2.5 seconds without refreshing.
   - Toggle browser DevTools Network to **Offline** for 10 seconds, then restore **Online** — verify the **CATCHING UP** banner appears and all missed balls replay in exact sequence order.
4. **Auth, Predictions, Chat & AI:**
   - Sign up a new fan account at `/signup`, submit an over prediction, send a chat message, and test **Ask the Match**.
   - Log in with your configured `ADMIN_EMAIL` / `ADMIN_PASSWORD` and open `/admin` to verify simulator telemetry and manual trigger permissions.
