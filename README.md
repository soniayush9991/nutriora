# Nutriora — good food, tracked simply

India-focused nutrition diary: Indian + international foods, branded products (Open Food Facts), homemade recipes, goals, history/trends, AI meal-photo and voice logging (always review-before-save), plus activity, intake/lab records, diet planner, avatar and portraits.

```bash
npm install
npm run dev                 # web :5173 (Vite) + API :8787 (tsx)
npm test                    # 77 tests: calculations, OFF mapping, search, auth, isolation, AI wiring (mocked upstreams)
npm run build && npm start  # production: API serves dist/ on :8787
```

| Env var | Purpose |
|---|---|
| `ANTHROPIC_API_KEY` | meal photo, voice parsing, diet planner. Without it those features show a clear "not configured" error — nothing is simulated. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | turn on “Continue with Google” (see below) |
| `GOOGLE_REDIRECT_URI` | default `http://localhost:5173/api/auth/google/callback`; set to your real domain in production |
| `NUTRIORA_MODEL` | default `claude-sonnet-5-5` |
| `OPENAI_API_KEY` | portrait image editing (`gpt-image-1`). Without it portraits report "not configured". |
| `NUTRIORA_DATA` | data dir (default `server/data`: `db.json`, `portraits/`, `outbox.log`) |
| `API_PORT` | (dev) port Vite proxies `/api` to; default 8787 |
| `NUTRIORA_DEV_MAIL` | `1` = no email provider; confirm/reset links are written to `outbox.log` **and returned to the UI**. Default on outside production, off in production. |

## Layout
`src/domain` pure logic (nutrients, scaling, recipes, goals, target history, aggregation, wellness validators — shared by server and demo) · `src/data` catalogue + search + Open Food Facts mapping · `src/store` auth, browser-local nutrition store (per account/demo scope), wellness store (server vs in-memory demo) · `src/ui` screens · `src/three` login plate · `server/` accounts, wellness API, AI, OFF proxy.

## Decisions (from reviewing leading trackers)
- **Photo / voice / barcode are table stakes** (MyFitnessPal, Cronometer, Lose It all ship them, mostly behind paid tiers). Here they're free but **always** land in a review list: editable food, serving and quantity per item, confidence badges, "add a missed item", unresolved items block confirmation.
- **Data provenance badges** (Cronometer separates verified from user-submitted data): *Reference data* / *Community data* / *Your entry* / *Recipe*, plus "—" and `*` completeness markers. Patterns ("often below target") only judge days where every logged food had data for that nutrient.
- **Speed**: recent foods, copy-from-previous-day per meal, suggested meal by time, undo on delete.
- **Diary entries snapshot nutrition** at log time; editing a recipe/food never rewrites history. **Targets are versioned by date**, so past days compare against the target that applied then.
- **Browser speech API** for voice (no audio leaves the device or is stored; falls back to typing).
- **Intake vs labs**: extra-intake records are never added to diary totals (no double counting); lab results are stored/displayed verbatim with no flags or interpretation.
- Activity burn is shown **beside** intake, never added to the calorie target.
- Goal estimates: adults only (18+), 1,200 kcal floor, "Other" uses a midpoint constant that is explained in the UI.
- Light theme only (PRD: no dark mode). Desktop gets a two-column layout above 960 px.

## Design (v2 redesign)
Botanical green with frosted glass everywhere a surface can sit on the backdrop: `.glass` / `.frost` (backdrop blur + saturation, translucent gradient, inner highlight, fine noise grain) over a fixed blurred-leaf layer (`Flora` in `src/ui/kit.tsx`). Five-tab glass bar: Today · Add food · Scan · History · You.

Screens added in the redesign: Your meals, You hub, Profile & goals (allergies, conditions, routine), Daily targets tiles, Inspiration portrait page (variants, regenerate), Connected apps, App settings (reduce motion, export/delete), Help, About, “Saved from Nutriora” starter recipes (nutrition computed from catalogue ingredients), and **lab-report upload** (`POST /api/ai/labs`, image or PDF → rows exactly as printed → you review → save).

Deliberate departures from the mockups:
- **Lab results** show “Below / Within / Above printed range” against the range on *your* report, not “Low / Good”, and there is no AI “key insight” advice — the app must not interpret results.
- **Connected apps** say “Not yet” instead of “Connect”, and nothing shows as “connected / last synced”: no integration exists, Nike has no public API, and Apple Health / Google Fit aren’t reachable from a web app.
- **Photos** in the mockups are replaced by emoji tiles and an SVG bowl illustration (no photo assets ship). Drop real images into `public/` to upgrade.
- The calendar has Goal met / Partial / No log (no red “not met”), keeping wording neutral.

## Google sign-in setup
1. In [Google Cloud Console](https://console.cloud.google.com/) → *APIs & Services* → *OAuth consent screen*: create an **External** app (name “Nutriora”, your support email). Scopes: `openid`, `email`, `profile`. While in testing, add your Gmail as a test user.
2. *Credentials* → *Create credentials* → *OAuth client ID* → **Web application**. Authorised redirect URI: `http://localhost:5173/api/auth/google/callback` (add your production URL later).
3. Put the two values in a file named `.env` in the project folder (it is git-ignored), then run `npm run dev`:
   ```
   GOOGLE_CLIENT_ID=
   GOOGLE_CLIENT_SECRET=
   ```

The flow is OAuth 2.0 authorization code + PKCE with a one-time `state`. Only verified Google emails are accepted; a Google sign-in with the same email as an existing account links to it.

## Grocery agent (sandbox)
An autonomous buyer for household staples (`src/domain/agent.ts` engine, `server/agent.ts` service, `src/ui/Agent.tsx` screens):
- **Preference graph**: hard diet rules (never broken — enforced in candidate filtering and re-checked in tests for every rule × category), soft preferences, budget, delivery slot, weights.
- **Depletion prediction**: per-staple pace in packs/day; “it ran out” blends observed pace (EWMA 0.4).
- **Multi-store scoring**: `Score = w1·freshness + w2·price + w3·delivery − w4·carbon` (+ soft bonuses); **basket split** tries every store subset, minimising price + delivery fees − value of quality.
- **Governance**: Supervised 30% / Semi-autonomous 70% (default) / Autopilot 100%; a 92% confidence gate; new foods always ask; pause, frozen card, per-order cap, monthly cap and weekly budget always win over the mode (and are re-checked at payment).
- **Checkout**: single-use virtual card number per order, merchant-category allow-list.
- **Post-order**: status timeline, cold-chain readings, automatic refunds for late deliveries (fee) and missing items, delivered items refill the pantry.
- **Morning check-up** once a day after 7 am while the server runs; morning briefing on Today; full activity log.

**Everything commercial is simulated**: three sandbox stores with illustrative ₹ prices (`src/data/sandboxStores.ts`), a sandbox card and a sandbox clock (fast-forward controls in the app). Indian quick-commerce apps don’t offer public ordering APIs, and real autonomous payments need a payment partner and RBI e-mandate compliance. Real merchants plug in behind the `Store`/`Product` shape.

## Deploy to Vercel
The same code runs as a static app plus one serverless function (`server/vercel.ts`), built by `npm run vercel-build` into `.vercel/output`. Data lives in Redis instead of a file.

1. Vercel project → **Storage** → add **Upstash for Redis** (free plan) and connect it to the project. This sets `KV_REST_API_URL` / `KV_REST_API_TOKEN` (the `UPSTASH_REDIS_REST_*` names work too).
2. **Settings → Environment Variables** (Production): `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `CRON_SECRET` (any long random string). Optional: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `NUTRIORA_TZ` (default `Asia/Kolkata`).
3. In Google Cloud, add `https://<your-domain>/api/auth/google/callback` as a redirect URI. The app uses the project's production domain automatically; set `GOOGLE_REDIRECT_URI` only to override it.
4. Push to `main` (or redeploy).

Differences from running locally:
- **Sign-in is Google only.** No email provider is connected, so email sign-up and password reset are turned off.
- **The grocery agent checks once a day**, around 7 am India time (free-plan schedules can drift up to an hour). Orders update when you open the app.
- **Uploads are capped at 4.5 MB** by Vercel: photos are shrunk before upload; PDF reports must be under 3 MB.
- All records are one Redis document with a write lock: fine for personal use, not for heavy traffic.
- Preview deployments share the production database unless you connect a separate one.

## Food data
| Source | What | Notes |
|---|---|---|
| **INDB** — [Indian Nutrient Databank](https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-) (Vijayakumar A, et al., 2024), **CC BY 4.0** | 982 cooked Indian (and some international) recipes, per 100 g, with household servings | Generated into `src/data/indb.ts`. No B12 in source (unknown). Vitamin A kept only when no plant carotenoids are reported. Deep-fried dishes carry a warning (INDB counts all frying oil as absorbed). 32 entries whose energy disagrees with their macros by >35% were dropped; implausible serving weights were dropped per unit. |
| Nutriora basics (`src/data/foods.ts`) | ~157 raw ingredients and common foods | Approximate values compiled by hand; badged “Nutriora estimate”. |
| Open Food Facts (ODbL) | Branded products by name or barcode | Community data; sparse for Indian brands. If India-tagged search finds nothing, it widens to worldwide and says so. |
| **Your label photos** (`POST /api/ai/label`) | Any pack | Photo of the nutrition panel → values for one column (per 100 g preferred) → you review → saved to My foods (with barcode, so it’s found next time). kJ→kcal and salt→sodium conversions are disclosed; implausible values are dropped. |

## Status vs the PRD
| Verified in a real browser this session | Wiring tested with mocked upstream only | **Not done / needs you** |
|---|---|---|
| Sign-up → confirm link → sign-in → sign-out; demo isolation; manual logging; history/calendar; scan review & voice review flows; diet-plan streaming UI; menu (Esc/outside click); no horizontal overflow at 280 px and 200 % text on all screens; 3D plate renders | Anthropic calls (meal, voice, plan stream, credits/denial mapping, no retry), OpenAI portrait call, OFF search/barcode paths (OFF also hit live: barcode ✓, search ✓) | **Google sign-in** (button reports "not set up"); **real email delivery** (dev mailer only); portrait provider unverified against live OpenAI; real-model accuracy of food recognition; screen-reader pass; camera barcode scanning; nutrition cloud sync; Strava/Nike |

**Food data is approximate** (157 hand-compiled rows in IFCT/USDA style, many micronutrients blank) — replace with licensed IFCT/USDA data via `buildCatalog()` before real use. Server storage is a JSON file (single process); swap `server/db.ts` for a real database before multi-instance deployment.
