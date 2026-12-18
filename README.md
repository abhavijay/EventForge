# EventForge — Fault-Tolerant Webhook Delivery & AI Replay Engine

[![EventForge CI](https://github.com/abhavijay/EventForge/actions/workflows/ci.yml/badge.svg)](https://github.com/abhavijay/EventForge/actions/workflows/ci.yml)

**Live Demo:** https://eventforge-kappa.vercel.app · **API Health:** https://eventforge-api-lqcq.onrender.com/api/health · **Code:** https://github.com/abhavijay/EventForge

EventForge is a MERN + Redis/BullMQ webhook infrastructure gateway built with **plain JavaScript** (Node.js + React) — no TypeScript build step. It is built for reliability, observability, and AI-assisted failure debugging. Events are accepted with `202 Accepted`, delivered asynchronously, signed with HMAC-SHA256, retried with jittered backoff, isolated by a circuit breaker, and recovered from a DLQ with AI root-cause diagnosis and one-click replay.

> **Free-tier note:** the live frontend is on Vercel and the backend on Render. Render's free instance sleeps after ~15 minutes of inactivity, so the first request may take 30–50 seconds. The deployed demo runs in `memory / memory / heuristic` mode; add MongoDB, Redis, and Gemini credentials to switch on the full production stack.

## Architecture

```mermaid
flowchart LR
  Client[Producer / API client] -->|POST /events + Idempotency-Key| API[Express API]
  API -->|dedupe| Redis[(Redis: SET NX EX 86400)]
  API -->|202 Accepted| Queue[BullMQ Queue]
  Queue --> Worker[Delivery Worker]
  Worker --> CB{Circuit breaker allowed?}
  CB -->|no| Retry[Requeue after 5s]
  CB -->|yes| RL{Rate limit ok?}
  RL -->|no| Smooth[Requeue after 1.1s]
  RL -->|yes| HMAC[Sign with HMAC-SHA256]
  HMAC --> Receiver[Mock / real receiver]
  Receiver -->|2xx| Delivered[DELIVERED]
  Receiver -->|failure| Backoff[Exponential backoff + jitter]
  Backoff --> Worker
  Backoff -->|max attempts| DLQ[DEAD_LETTER + alert preview]
  DLQ --> AI[AI Failure Doctor]
  AI --> Replay[Replay -> PENDING -> Queue]
```

## Core Features

- **Asynchronous Delivery Queue (BullMQ + Redis):** fast `202 Accepted` ingestion with background workers; in-memory timer fallback when Redis is absent.
- **HMAC-SHA256 Signing:** signs outgoing payloads (`X-EventForge-Signature: t=...,v1=...`) with a 5-minute replay window and `timingSafeEqual` verification.
- **Idempotency Protection:** repeated `Idempotency-Key` submissions are ignored via Redis `SET NX EX 86400` plus a MongoDB unique index.
- **Per-Endpoint Circuit Breaker & Rate Limiter:** `CLOSED -> OPEN -> HALF_OPEN` after 5 failures / 15s cooldown, and per-second delivery caps that smooth bursts instead of dropping events.
- **Exponential Backoff + Dead-Letter Queue (DLQ):** `2s -> 4s -> 8s ... max 30s` with 0–25% jitter, plus one-click single/bulk replay.
- **AI Failure Doctor & Payload Generator:** diagnoses root causes and generates test payloads via Google Gemini, with a deterministic rule-based fallback.
- **Interactive Chaos Simulator:** live mock receiver modes (`healthy`, `slow`, `500 crash`, `429 rate-limit`, `401 auth mismatch`) + traffic burst trigger and HMAC-verified receipts.
- **Observability dashboard:** success rate, p95/avg latency, retry/DLQ counts, open circuits, event stream and filters — all workspace-scoped.

## 2-Minute Demo (for recruiters)

1. Open https://eventforge-kappa.vercel.app — header shows `DB: memory · Queue: memory · AI: heuristic` (expected on the free demo).
2. Go to **Chaos Simulator** → choose **Crash (HTTP 500)** → **Fire Burst** (e.g. 6 events).
3. Go to **Overview** — watch retries rise, circuit become `OPEN`, and p95 latency update.
4. Switch mode back to **Healthy**; after the 15s cooldown the circuit goes `HALF_OPEN -> CLOSED` and events become `DELIVERED` with verified HMAC receipts.
5. Open **Logs & DLQ** → run **AI Diagnose** or **Replay All DLQ** on any failed event.
6. Optional API check — send the same idempotency key twice; the second call returns `duplicate: true` and creates no new event.

## API Quick Reference

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/events` | Ingest an event (`endpointId`, `eventType`, `payload`, `idempotencyKey`) |
| `GET` | `/api/events?workspace=&status=` | List events |
| `GET` | `/api/events/stats?workspace=` | Success rate, p95, retry/DLQ counts |
| `POST` | `/api/events/:id/replay` | Replay one event |
| `POST` | `/api/events/replay-dlq` | Replay all DLQ events (max 200) |
| `POST` | `/api/simulator/mode` | Set mock receiver mode |
| `POST` | `/api/simulator/burst` | Fire a burst of test events |
| `GET` | `/api/health` | Service + connection modes |

```bash
curl -X POST https://eventforge-api-lqcq.onrender.com/api/events \
  -H "Content-Type: application/json" \
  -d '{"endpointId":"<your-endpoint-id>","eventType":"payment.succeeded","payload":{"amount":1999},"idempotencyKey":"demo-key-001"}'
```

## Quick Start (Local)

### 1. Backend
```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. EventForge works immediately in **Local Dev Memory Mode** and automatically switches to **MongoDB Atlas + Redis/BullMQ + Gemini AI** when `MONGODB_URI`, `REDIS_URL`, and `GEMINI_API_KEY` are added to `backend/.env`.

## Testing

```bash
cd backend && npm test
```

18 tests cover HMAC sign/tamper/stale-timestamp, backoff bounds/cap/jitter, circuit-breaker threshold/cooldown/HALF_OPEN/recovery, rate-limit windows, 24h idempotency expiry, replay state reset, and AI heuristic fallback. `.github/workflows/ci.yml` runs backend tests + both builds on every push to `main`.

## Design Notes / Trade-offs

- Delivery is **at-least-once**; idempotency keys make it effectively-once for consumers.
- Jitter prevents a thundering herd when many failed events retry together.
- Graceful degradation keeps the demo runnable with zero external services.
- The frontend is on Vercel, but the backend stays on Render because BullMQ/timer workers need a long-running process; Vercel serverless functions would kill in-flight retries.
- Current limitations: demo memory mode loses data on restart, DLQ alert is a preview (not sent to Slack), event lists are capped, and inbound API auth is not yet implemented.

## Production Upgrade

| Service | Benefit | Setup |
|---|---|---|
| MongoDB Atlas | Durable events/endpoints, unique idempotency index | Set `MONGODB_URI` on Render |
| Upstash Redis | Real BullMQ queue, shared rate-limit/circuit counters | Set `REDIS_URL` on Render |
| Google Gemini | Real AI Failure Doctor + payload generation | Set `GEMINI_API_KEY` on Render |
| GitHub Student Pack | Free credits/domain for the above | https://education.github.com/pack |

## Deployment

See [DEPLOY.md](./DEPLOY.md) for the exact Vercel + Render steps.
