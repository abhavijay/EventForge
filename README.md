# EventForge — Fault-Tolerant Webhook Delivery & AI Replay Engine

EventForge is a production-grade MERN + Redis/BullMQ webhook infrastructure gateway built for reliability, observability, and AI-assisted failure debugging.

## Core Features
- **Asynchronous Delivery Queue (BullMQ + Redis):** Fast `202 Accepted` ingestion with background workers.
- **HMAC-SHA256 Signing:** Signs outgoing payloads (`X-EventForge-Signature`) with replay-window timestamps.
- **Idempotency Protection:** Deduplicates repeated `Idempotency-Key` submissions in Redis.
- **Per-Endpoint Circuit Breaker & Rate Limiter:** Automatically isolates failing endpoints (`CLOSED` → `OPEN` → `HALF_OPEN`) and enforces per-second rate caps.
- **Exponential Backoff + Dead-Letter Queue (DLQ):** Retries with jitter and supports 1-click single/bulk event replay.
- **AI Failure Doctor & Payload Generator:** Diagnoses root causes and generates test event payloads via Google Gemini (with built-in heuristic fallback).
- **Interactive Chaos Simulator:** Live mock receiver toggles (`healthy`, `slow`, `500 crash`, `429 rate-limit`, `401 auth mismatch`) + traffic burst trigger.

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

Open `http://localhost:5173`. EventForge works immediately in **Local Dev Memory Mode** out of the box, and automatically switches to **MongoDB Atlas + Redis/BullMQ + Gemini AI** when you add `MONGODB_URI`, `REDIS_URL`, and `GEMINI_API_KEY` in `backend/.env`.

## Using Your GitHub Student Developer Pack
1. **MongoDB Atlas (\$50 Credits):** Create a cluster and paste your URI into `MONGODB_URI`.
2. **Microsoft Azure (\$100 Credits):** Deploy the containerized backend (`backend/Dockerfile`) and Azure Cache for Redis.
3. **Namecheap / Name.com (Free Domain):** Point a `.tech` or `.me` domain to your Vercel frontend + Azure API.
4. **GitHub Actions:** Automated CI runs backend tests + TypeScript builds on every push via `.github/workflows/ci.yml`.
