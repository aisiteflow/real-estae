# HomeJury

**12 AI buyers judge your listing before the market does.**

HomeJury is a SaaS web application for global real estate agents and brokerages. Upload listing photos, price, and description — HomeJury simulates 12 distinct, market-specific buyers touring the property and delivers:

- **Appeal Score & Verdict** (`UNDERPRICED` / `FAIR` / `OVERPRICED`, predicted days on market, ideal buyer)
- **12 Buyer Cards** with age, household, max budget, first impression, loves, dealbreakers, and real offer amount (`BUY` / `MAYBE` / `PASS`)
- **Interactive Cross-Examination** — interview any of the 12 jurors in character (*"What would make you offer asking?"*)
- **Fix-it ROI Table** — grouped objections with estimated repair cost range and sale-price uplift
- **Photo-by-Photo Critique** — scores 1–10 and reshoot/staging notes
- **Jury-Proof Copy Rewrite & Seller Talking Points**
- **Shareable, Printable Seller Report** (`/r/:shareId`) — white-labeled on Pro & Brokerage plans

---

## Requirements

- **Node.js 22.13+** (tested on Node 24; uses built-in `node:sqlite`, `node:http`, `node:crypto`, and `fetch` — zero framework/ORM/Stripe SDK bloat)

## Local Quickstart

```bash
npm install
npm start
```

Open **http://localhost:3000** (or **http://localhost:3000/r/demo** for the sample verdict report).

Out of the box, HomeJury runs with:
- **Built-in Simulator Engine** (deterministic, works offline with `$0` API cost for local demos)
- **Demo Billing Mode** (plan upgrades apply instantly without Stripe keys)

---

## Activating Live AI (Google Gemini)

1. Get an API key from [Google AI Studio](https://aistudio.google.com/apikey).
2. Copy `.env.example` to `.env` and set:
   ```env
   GEMINI_API_KEY=your_key_here
   GEMINI_MODEL=gemini-4-hydrogen
   ```
3. Restart the server. HomeJury will automatically use Gemini multimodal vision to inspect uploaded listing photos and generate market-specific buyers + live cross-examination answers.

---

## Activating Live Payments (Stripe)

1. In the Stripe Dashboard, create 3 recurring monthly products/prices:
   - **Agent** (`$39/mo`)
   - **Pro** (`$99/mo`)
   - **Brokerage** (`$299/mo`)
2. Set in `.env`:
   ```env
   APP_URL=https://yourdomain.com
   STRIPE_SECRET_KEY=sk_live_...
   STRIPE_WEBHOOK_SECRET=whsec_...
   STRIPE_PRICE_AGENT=price_...
   STRIPE_PRICE_PRO=price_...
   STRIPE_PRICE_BROKERAGE=price_...
   ```
3. Point a Stripe Webhook at `https://yourdomain.com/api/stripe/webhook` listening to:
   - `checkout.session.completed`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`

---

## Running Tests

```bash
npm test
```

Runs `tests/smoke.js` against an isolated temporary SQLite database and temporary port, verifying all pages, auth, profile updates, photo uploads, jury verdicts, cross-examination, Free plan quota enforcement, demo billing upgrades, and deletion.

---

## Deploying to Production

- **Render (1-click blueprint):** Push to GitHub and deploy using `render.yaml` (includes a persistent `/var/data` disk for SQLite + uploaded photos).
- **Docker / VPS / Railway / Fly.io:** Build with the included `Dockerfile` and mount a persistent volume at `/var/data` (`DATA_DIR=/var/data`).
