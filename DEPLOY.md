# EventForge — Deploy Guide (Vercel + Render)

> Frontend Vercel par, backend Render par. Vercel serverless long-running BullMQ worker ko support nahi karta, isliye backend ko persistent host (Render) par rakha hai. Free tier se chal jayega.

## ⚠️ Tumhe pehle ye 3 login karna hai (browser me)
1. https://github.com/login — GitHub account (`abhavijay`)
2. https://vercel.com/login — "Continue with GitHub" se login kar do
3. https://render.com — "Sign up with GitHub" se login kar do

Mai tumhare credentials ke bina login/push nahi kar sakta, isliye neeche ke commands tumhe chalane honge.

---

## Step 1 — GitHub par repo bana ke code push karo

1. https://github.com/new kholo
2. Repository name: `eventforge` · Public · **Create repository** (empty, README_mat daalo)
3. Tumhare PC par ye commands chalao (PowerShell):

```powershell
cd "C:\Users\Dell\.gemini\antigravity\scratch\eventforge"
git remote add origin https://github.com/abhavijay/eventforge.git
git branch -M main
git push -u origin main
```

> Push ke time GitHub "Sign in with browser" pop-up dega — uspe click kar ke browser login approve kar do. (Main locally `git init` + pehla commit already kar chuka hoon.)

---

## Step 2 — Backend Render par deploy karo

1. https://dashboard.render.com → **New → Blueprint**
2. `abhavijay/eventforge` repo select karo → `render.yaml` automatically detect hoga → **Apply**
3. Service `eventforge-api` ban jayegi. Settings → Environment me:
   - `CLIENT_ORIGIN` = Step 3 ki Vercel URL (abhi ke liye placeholder chalega, baad me update karna)
   - `MONGODB_URI`, `REDIS_URL`, `GEMINI_API_KEY` — **khali chhod do** (app memory mode me chal jayegi)
4. Deploy complete hone do (5–10 min). URL copy karo, jaise:
   `https://eventforge-api.onrender.com`

> Dockerfile plain JavaScript par chalata hai: `node:22-alpine` → `npm ci --omit=dev` → `COPY src ./src` → `node src/server.js`, port 5000. Koi TypeScript build step nahi hai.

---

## Step 3 — Frontend Vercel par deploy karo

1. https://vercel.com/new → **Add New → Project** → `abhavijay/eventforge` import karo
2. **Configure Project** me:
   - **Root Directory**: `Edit` → `frontend` → Continue
   - Framework preset: **Vite** (auto detect)
   - **Environment Variables**:
     | Key | Value |
     |---|---|
     | `VITE_API_URL` | `https://eventforge-api.onrender.com` (Step 2 wali URL) |
3. **Deploy** dabao. 1–2 min me URL mil jayegi:
   `https://eventforge-xxxx.vercel.app`

> `frontend/vercel.json` SPA rewrite karta hai (refresh par 404 nahi aata).

---

## Step 4 — CORS update (zaroori)

Render dashboard → `eventforge-api` → **Environment** → `CLIENT_ORIGIN` ko actual Vercel URL se replace karo:

```
CLIENT_ORIGIN=https://eventforge-xxxx.vercel.app
```

Save → auto redeploy. Ab browser se API calls allowed hongi.

---

## Step 5 — Verify karo ✅

1. Vercel URL kholo → dark navy header + white cards wala dashboard dikhega
2. Header me status: `DB: memory · Queue: memory · AI: heuristic` — ye normal hai (free mode)
3. **Chaos Simulator** tab → mode `Crash (HTTP 500)` → **Fire Burst** → 8 sec baad **Overview** me retries/DLQ dikhenge
4. Mode wapas `Healthy` → **Logs & DLQ** → **Replay All DLQ** → sab `DELIVERED`

---

## Production upgrade (baad me, free)

| Service | Kya deta hai | Setup |
|---|---|---|
| MongoDB Atlas | Data restart ke baad bhi bachega | URI → Render `MONGODB_URI` |
| Upstash Redis | Real BullMQ queue + idempotency | URL → Render `REDIS_URL` |
| Google Gemini | Real AI Failure Doctor | Key → Render `GEMINI_API_KEY` |

> Render free tier 15 min idle ke baad sleep jata hai aur memory mode me data reset hota hai — demo ke liye theek hai. Real 24×7 ke liye above upgrade karo.

---

## Resume me URL lagao

```
EventForge — Live Demo: https://eventforge-xxxx.vercel.app | GitHub: https://github.com/abhavijay/eventforge
```
