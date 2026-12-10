# HomeJury Hourly Build Log

## Initial Build & Verification
- **Core App**: Built HomeJury (`server.js`, `lib/db.js`, `lib/jury.js`, `lib/billing.js`, `public/*`, `tests/smoke.js`).
- **Demo Assets**: Added 5 architectural SVG illustrations under `public/img/demo/`.
- **Verification**: `npm test` passed all end-to-end smoke tests.
- **GitHub Remote**: Configured `origin` -> `https://github.com/aisiteflow/real-estae.git`.

## Hour 1 Update (Vercel Fix, Analytics, Paid Gemini Key & Initial SEO)
- **Vercel Deployment Fix**: Added `api/index.js` + `vercel.json` + `/tmp/homejury-data` fallback in `lib/db.js` and serverless handler export in `server.js` so `real-estae-tau.vercel.app` runs cleanly without read-only filesystem or routing errors.
- **Vercel Web Analytics**: Added `/_vercel/insights/script.js` to `index.html`, `app.html`, `report.html`, and all blog pages.
- **Live Gemini AI**: Configured `GEMINI_API_KEY` in local `.env` (gitignored).
- **SEO Launch**: Added `public/robots.txt`, `public/sitemap.xml`, `public/blog/index.html`, and first 2 illustrated SEO guides (`/blog/why-homes-sit-on-market-ai-buyer-jury`, `/blog/how-to-justify-price-reduction-to-seller`).

## Hourly Iteration 1
- **SEO Content (+2 guides, 4 total)**: Added `/blog/real-estate-listing-photo-order-guide` and `/blog/fair-housing-safe-real-estate-listing-copy` with SVG diagrams, updated `public/blog/index.html` and `public/sitemap.xml`.

## Hourly Iteration 2 (SEO Blitz — 10 Total Illustrated Guides + Schema.org)
- **6 New Illustrated SEO Guides**: Added `/blog/win-more-listing-appointments-with-buyer-data`, `/blog/home-staging-roi-what-actually-increases-sale-price`, `/blog/zillow-rightmove-first-7-days-launch-checklist`, `/blog/real-estate-objection-handling-open-house-feedback`, `/blog/how-real-estate-investors-evaluate-overpriced-listings`, and `/blog/ai-tools-for-real-estate-agents-2026-guide`.
- **Technical SEO**: Added `SoftwareApplication` JSON-LD structured data and canonical URL on `index.html`, plus updated `public/blog/index.html` and `public/sitemap.xml` (14 indexed URLs).
- **Schedule Restored**: Re-activated 48-hour hourly cron (`0 * * * *`).

## Hourly Iteration 3 (Country-Targeted High-Intent White-Hat SEO — 15 Total Guides)
- **Target Markets**: USA (`Zillow`), UK (`Rightmove`), Canada (`Toronto/Vancouver`), Australia (`REA/Domain`), UAE (`Dubai Property Finder/Bayut`).
- **SEO Standards**: Unique human-readable copy, `Article` JSON-LD schema, canonical links, OpenGraph tags, SVG visuals, zero spam/keyword-stuffing.

## Hourly Iteration 4 (Google Sign-In + Lemon Squeezy $39/mo Integration)
- **Google OAuth 2.0**: Added `GET /api/auth/google` and `GET /api/auth/google/callback` (zero external deps) + "Continue with Google" / "Save with Google" UI in `public/app.html` & `public/js/app.js`. Guest sessions automatically upgrade when signing in with Google.
- **Lemon Squeezy ($39/mo Week 1 Plan)**: Replaced Stripe with Lemon Squeezy REST API checkout + `X-Signature` webhook (`/api/lemonsqueezy/webhook`) in `lib/billing.js` & `server.js`, and focused Week 1 pricing on Free ($0) + Agent ($39/mo).

## Hourly Iteration 5 (Luxury UI/Background Overhaul, Jury Filter/Sort & 17 Total SEO Guides)
- **UI & Background Polish**: Upgraded `public/css/styles.css` with multi-layered ambient luxury radial gradients, deeper ink navy palette, and frosted glassmorphism cards.
- **New Feature**: Added interactive `All / BUY / MAYBE / PASS` juror filter pills + `Highest Offer` sort button in `public/js/render.js`.
- **Lemon Squeezy Direct Checkout**: Wired `https://aisiteflow.lemonsqueezy.com/checkout/buy/db112446-10ed-44c3-a4c3-41d4d051716b` in `lib/billing.js` so $39/mo checkout works immediately.
- **SEO (+2 guides, 17 total)**: Added `/blog/how-to-price-a-home-that-sat-expired-on-mls` and `/blog/best-real-estate-listing-headline-formulas`.

## Hourly Iteration 6 (Scheduled Cron #1 — Seller Pitch Email + 19 Total SEO Guides)
- **Feature**: Added 1-click **"Copy seller email"** button in `/app` trial header (`public/js/app.js`) generating a ready-to-send seller email with Appeal Score, viewing rate, top objection, and share link.
- **SEO (+2 guides, 19 total)**: Added `/blog/uk-leasehold-epc-listing-objections-estate-agents` (UK) and `/blog/us-new-construction-vs-resale-buyer-objections` (USA) with SVG diagram, JSON-LD `Article` schema, canonical links, and sitemap update.

## Hourly Iteration 7 (Live Gemini v1beta Fix + Lemon Squeezy Webhook Test)
- **Critical AI Fix**: Set `apiVersion: 'v1beta'` on `GoogleGenAI` client in `lib/jury.js` and verified live against `gemini-4-hydrogen` (`runJury` + `crossExamine` both succeeded with real Gemini AI).
- **Webhook Verification**: Added signed `X-Signature` HMAC-SHA256 `subscription_cancelled` & `subscription_created` tests to `tests/smoke.js`.

## Hourly Iteration 8 (Clean White Luxury Theme + Animations + Long-Form Editorial SEO)
- **Complete Visual Redesign**: Converted `public/css/styles.css` to a crisp gallery-white luxury theme (`#FAFAF8` / `#FFFFFF` cards, `#0F172A` editorial slate ink, `#D97706` amber-gold, `#059669` emerald) with smooth floating courtroom animation, hover lifts, and high-contrast readability across landing, `/app`, `/blog`, and `/r/:shareId`.
- **Long-Form SEO Content**: Upgraded flagship guides (`why-homes-sit-on-market-ai-buyer-jury.html`, `how-to-justify-price-reduction-to-seller.html`) to deep 900+ word editorial guides with light-mode SVG diagrams and copy-paste agent scripts.

## Hourly Iteration 9 (Schedule Restored + Light-Mode Long-Form Upgrade)
- **Schedule Restored**: Re-activated 40-hour cron (`0 * * * *`, `task-455`) after server restart.
- **Blog Upgrade**: Upgraded `zillow-listing-getting-views-no-showings-fix.html` to full 7-point long-form editorial guide with light-mode SVG funnel diagram matching the white luxury theme.

## Hourly Iteration 10 (Scheduled Cron #2 — Save PDF Button + 2 Light-Mode Long-Form Upgrades)
- **Feature**: Added **⬇ Save PDF** action button directly in `/app` trial header (`public/js/app.js`).
- **Long-Form SEO Upgrades**: Upgraded `real-estate-listing-photo-order-guide.html` and `home-staging-roi-what-actually-increases-sale-price.html` to deep editorial guides with light-mode SVG diagrams matching the white luxury theme.

## Hourly Iteration 11 (Login & Mobile Polish + Full Screenshot Walkthrough SEO Guide)
- **Auth & Google OAuth Hardening**: Sanitized `x-forwarded-proto` in `server.js`, redirected Google OAuth cancellations/errors cleanly to `/app?google_err=...`, and added **"← Continue without account (Guest)"** escape button in `public/app.html` & `public/js/app.js`.
- **Mobile View Polish**: Fixed 360px–560px form grid stacking (`grid-column: auto !important`), compact scrollable sidebar trial list, and mobile hero/report alignment in `public/css/styles.css`.
- **Real Screenshot Walkthrough Guide**: Captured live app screenshots (`public/img/guide/landing.png`, `courtroom.png`, `verdict.png`) and published `/blog/how-homejury-works-complete-walkthrough` explaining how HomeJury works and its honest limitations.

## Hourly Iteration 12 (Blog Light-Mode SVG Consistency + Before/After Score Delta)
- **Visual Consistency**: Converted all remaining 6 blog SVG diagrams (`win-more-listing-appointments-with-buyer-data`, `zillow-rightmove-first-7-days-launch-checklist`, `real-estate-objection-handling-open-house-feedback`, `how-real-estate-investors-evaluate-overpriced-listings`, `fair-housing-safe-real-estate-listing-copy`, `uk-leasehold-epc-listing-objections-estate-agents`) to match the clean white luxury palette.
- **New Feature**: Added automatic **Before/After Appeal Score delta** pill in `/app` when an agent re-runs a trial on the same address (`+X pts vs earlier trial`).

## Hourly Iteration 13 (Username+Password Auth + Google Direct Login)
- **Username Auth**: Updated `POST /api/auth/signup` and `POST /api/auth/login` + `public/app.html` & `public/js/app.js` so users can sign up with `First Name`, `Last Name`, unique `Username`, and `Password` (no email needed), and log in with `Username + Password` OR 1-click **Continue with Google** (while keeping instant guest access intact).
- **Verified**: Added duplicate-username rejection (`409`) and username login tests to `tests/smoke.js` (`npm test` passing).

## Hourly Iteration 14 (Scheduled Cron — Accessibility + 2 New SEO Guides, 22 Total)
- **Accessibility & UX**: Added `Escape` key handler to close modals and the cross-examination drawer (`public/js/app.js`), plus `role="status"` and `aria-live="polite"` on `#toast` (`public/js/render.js`).
- **SEO (+2 guides, 22 total)**: Added `/blog/luxury-home-marketing-why-high-end-listings-stall` (with light-mode SVG diagram) and `/blog/pre-listing-inspection-vs-buyer-objections-roi`, updating `public/blog/index.html` and `public/sitemap.xml`.

## Hourly Iteration 15 (12-Buyer Jury Executive Redesign + Cards/Table Switcher)
- **Jury Layout Overhaul**: Replaced cluttered tilted-stamp cards in `public/js/render.js` & `public/css/styles.css` with clean 3-column executive cards (header vote badge, Offer + Match % strip, concise quote & 2-tag pros/cons).
- **New Options**: Added **Cards / Table** view toggle, **Best Match ↓** & **Highest Offer ↓** sort pills, **All / BUY / MAYBE / PASS** filters, and **Copy Summary** button.

## Hourly Iteration 16 (Strict Auth Required — Removed Guest Mode)
- **Removed Guest Mode**: Removed auto-guest login and guest escape button; unauthenticated `/app` visitors now see the clean **Log in / Sign up** screen with **Continue with Google** + **Username & Password**.
- **Clean Navbar**: Simplified landing navbar to `Log in` (`/app?login=1`) and `Sign up` (`/app?signup=1`), with Google Sign-In inside the auth card.

## Hourly Iteration 17 (Full Auth, Serverless Persistence & UX Overhaul)
- **Global Navbar Auth Sync**: Added `public/js/nav.js` across `index.html`, `privacy.html`, and all 23 `/blog/*.html` pages so returning to Home or Blog keeps showing `👤 Name` + `Dashboard →` instead of `Log in / Sign up`.
- **Safe Logout & Delete Modals**: Added confirmation modals for `Log out` and `Delete trial`, visually separated `Log out` in the sidebar, and added a `🏠 Home` link.
- **Vercel Serverless Persistence**: Added `Cache-Control: no-store` on all `/api/*` responses, refreshed signed `hj_session` cookies on profile/billing updates, persisted trial photos in SQLite (`photos_data`) via `/api/trials-photo/:id/:num`, and added client vault auto-restore (`POST /api/trials/restore`).
- **Privacy & Profile Polish**: Prevented internal `@user.homejury` emails from leaking in profile or public seller reports; added optional `Public contact email`.
- **Auth & Courtroom UX**: Added password show/hide (`👁`) toggle, dynamic username labels, 3 global sample presets (`US Home`, `UK Flat`, `Dubai Condo`), `sessionStorage` draft auto-save, live formatted price preview, 1-click `★ Hero` photo reordering, sidebar trial search, and blog search/market filter pills.

## Hourly Iteration 18 (Scheduled Cron — Would Tour Filter + UK & Dubai Long-Form Upgrades)
- **Jury Filter Upgrade**: Added `Would Tour (X)` quick-filter pill in `public/js/render.js` for both Cards and Table views.
- **Long-Form SEO Upgrades**: Expanded `rightmove-property-not-selling-price-reduction-guide.html` (UK) and `dubai-real-estate-listing-standing-out-property-finder-bayut.html` (UAE) with light-mode SVG diagrams, `Article` schema, and actionable buyer checklists.

## Hourly Iteration 19 (Scheduled Cron — Jury Filter Accessibility & Empty State + AU & CA Long-Form Upgrades)
- **Accessibility & UX**: Added `aria-pressed` state synchronization across filter, sort, and view pills plus a clean `#juryEmpty` empty-state card with 1-click **"Show all 12 buyers"** reset button in `public/js/render.js`.
- **Long-Form SEO Upgrades**: Expanded `australia-private-treaty-vs-auction-buyer-feedback.html` (Australia REA/Domain) and `toronto-vancouver-condo-listing-sitting-on-market.html` (Canada Toronto/Vancouver) into deep white-hat editorial guides with light-mode SVG diagrams, `Article` JSON-LD schema, `/js/nav.js`, and Vercel Analytics.

## Hourly Iteration 20 (Scheduled Cron — Interactive Fix-it ROI Checklist + US & Copywriting SEO Upgrades)
- **Feature**: Added interactive Fix-it ROI checkboxes with per-trial `localStorage` persistence (`hj_fixes_<id>`), live `#fixProgressChip` uplift tracker, completed row strike/dim state, and 1-click **"Copy checklist"** button in `public/js/render.js`.
- **Long-Form SEO Upgrades**: Expanded `us-new-construction-vs-resale-buyer-objections.html` (USA resale vs builder incentives) and `best-real-estate-listing-headline-formulas.html` (90-character portal headline formulas) into long-form guides with light-mode SVG diagrams, `Article` JSON-LD schema, `/js/nav.js`, and Vercel Analytics.
