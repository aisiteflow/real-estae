# HomeJury Launch & Monetization Playbook ($0 Ad Spend)

HomeJury was built around a simple commercial truth: **real estate agents earn $5,000–$25,000+ per commission, so a $39–$299/mo tool that helps them win ONE extra listing or justify ONE price reduction pays for itself 10×–50× over.**

You don't need paid ads to get your first 100 paying agents. You have a built-in **Trojan Horse** inside the product.

---

## 1. Pricing & Revenue Math

| Plan | Price | Target Customer | Why They Upgrade |
|---|---|---|---|
| **Free** | $0/mo | Trying the jury (2 trials, 3 cross-exam Qs) | Gets hooked on the first verdict |
| **Agent** | **$39/mo** | Solo listing agents (20 trials, photo critique, 50 Qs) | Runs every listing + price-reduction talk |
| **Pro** | **$99/mo** | Top producers (unlimited + **White-Label** reports) | Wants *only* their own brand on seller PDFs |
| **Brokerage** | **$299/mo** | Team leads & offices (unlimited + recruiting edge) | Gives the tool to all agents at listing pitches |

### Realistic MRR Milestones
- **25 Agent + 10 Pro + 2 Brokerage** = `$975 + $990 + $598` = **$2,563/mo (~$30,750/yr)**
- **80 Agent + 35 Pro + 6 Brokerage** = `$3,120 + $3,465 + $1,794` = **$8,379/mo (~$100,500/yr)**

---

## 2. The "Trojan Horse" Acquisition Method (Highest Reply Rate)

Never send a cold message saying *"Buy my AI tool."* Instead, **give the agent a finished verdict on a listing they are currently struggling to sell.**

### Step-by-step:
1. Open **Zillow / Realtor.com (USA)**, **Rightmove / Zoopla (UK)**, **Realtor.ca (Canada)**, **REA / Domain (Australia)**, or **PropertyFinder / Bayut (Dubai)**.
2. Filter for **Days on Market: 30+ days** or **Price Reduced** in affluent suburbs ($450k–$1.5M).
3. Copy the listing's price, specs, description, and 4–6 photos into HomeJury.
4. Click **Summon the jury**, then click **Copy seller report link** (`/r/<shareId>`).
5. Send that exact link to the listing agent via email or Instagram/LinkedIn DM.

**Why this converts:**
- It is about *their* active listing, not generic SaaS spam.
- When they open `/r/<shareId>`, they see a polished verdict with a **12-buyer breakdown, Fix-it ROI, and Seller Talking Points** they can forward straight to their seller.
- At the bottom of Free/Agent reports is a button: **"Get a verdict on your own listing — free"**, bringing inbound signups automatically.

---

## 3. Ready-to-Send Outreach Templates

### A. Cold Email to Stale Listing Agents
> **Subject:** 12 buyers just toured 42 Maple Ridge Dr (weird finding)
>
> Hi [First Name],
>
> Saw 42 Maple Ridge has been on the market for [X] days. Out of curiosity, I ran your photos and listing copy through **HomeJury** — an AI panel of 12 market-matched buyers (first-timers, families, downsizers, investors).
>
> A few interesting takeaways came back — especially around **[top objection from the report, e.g., the upstairs bedroom photos / kitchen cabinets]**, plus an estimated Fix-it ROI breakdown and a rewritten hook.
>
> Here's the full report if it's useful for your next seller check-in (no login needed):
> **[Paste /r/shareId link]**
>
> If you want to run your upcoming listings before they go live, you get 2 free trials/month on the site.
>
> Best,
> [Your Name]

### B. Instagram / LinkedIn DM (Short & Punchy)
> Hey [First Name] — saw your listing on [Street Name]. I ran it through an AI buyer jury (12 simulated local buyers with real budgets & dealbreakers) and it flagged something super specific about [top hook / top objection]. Thought you'd find it useful for your seller convo: [link]

### C. Pitch to Managing Brokers / Team Leads ($299/mo)
> **Subject:** Giving your agents an unfair edge at listing appointments
>
> Hi [Broker Name],
>
> Every listing appointment comes down to the same fight: the seller wants an unrealistic price, and your agent only has comps.
>
> **HomeJury** lets your agents walk into a living room with a **white-labeled Buyer Jury Verdict** on the homeowner's property — showing how 12 simulated local buyers react to their photos, what they'd actually offer, and which $1,000 fixes add the most value.
>
> Happy to set up a free white-label trial for one of your active listings so your team can test it at this week's sales meeting. Want me to run one for you?

---

## 4. Week 1–4 Launch Checklist

- [ ] **Day 1 — Go Live:** Deploy via `render.yaml` or `Dockerfile` on a clean domain (`homejury.ai` / `gethomejury.com`). Add `GEMINI_API_KEY` and live `STRIPE_*` keys in `.env`.
- [ ] **Day 2–7 — 50 Trojan Horse Reports/Day:** Pick 1 metro area per day (Austin, Dallas, Miami, London, Toronto, Dubai). Send 50 personalized `/r/<shareId>` links/day. Track replies and signups.
- [ ] **Week 2 — Public Launch:** Post a 60-second screen recording (uploading a real stale listing -> dramatic deliberation -> cross-examining a juror -> seller report) on:
  - **Product Hunt**
  - **Reddit** (`r/realtors`, `r/RealEstateTechnology`, `r/SideProject`)
  - **X / LinkedIn / TikTok / Reels** (*"I asked 12 AI buyers why this $649k house isn't selling — look at Juror #4"*)
- [ ] **Week 3 — Partner With Real Estate Photographers & Stagers:** Give local listing photographers free Pro access — every time they deliver photos to an agent, they can include a HomeJury Photo Score report, putting your brand in front of dozens of agents per photographer.
- [ ] **Week 4 — Upsell Active Free/Agent Users to Pro ($99) & Brokerage ($299):** Email users who ran 2+ trials: offer a 14-day white-label Pro upgrade so their brokerage logo/name stands alone on seller reports.
