# FitCheck — Plan

_Date: 2026-12-20 · Status: approved, no code yet_

## Context

FitCheck is a HackTheFashion Global'26 entry (Try-On Commerce track). It brings Clothsy AI virtual try-on to live product pages through a Chrome extension, a backend proxy and a companion site.

- **Deadline:** Dec 31, 2026. Confirm the timezone on Devpost.
- **Judging:** Jan 1–8, 2027. The backend and some credits must keep working until then.
- **Judging rules:**
  - Stage 1 is pass/fail: the project must fit the theme *and* use the Clothsy try-on API.
  - Stage 2 has four equally weighted criteria: Technological Implementation, Design, Potential Impact and Quality of the Idea. Ties go to Technological Implementation.
  - The Devpost main page also lists "Tryon result: latency and accuracy".
- **Findings that shaped this plan:**
  - Clothsy already ships a shopper Chrome extension for single-item try-on on any site. FitCheck therefore leads with cross-store comparison and cited decisions; the try-on alone is a commodity.
  - The docs say new accounts get 20 free credits. We expect 100, and this plan budgets for both.
  - Uploaded image IDs and `resultUrl`s expire after 24 h.
  - Uploads are free, and a credit is spent only on a successful try-on.
  - Each account may start 12 try-ons, upload 30 images and make about 60 polls per minute.

## Decisions (2026-12-20)

| Area | Decision |
|---|---|
| Positioning | "Try on across stores, decide in one place." Try-on is the input; the cross-store compare and decision is the product. |
| Scope | Core + **Decision Card**. Out: friend vote link, outfit stacking, agentic look-alike finder, Depop. |
| Backend | Next.js (App Router) on Vercel + Supabase (Postgres + private Storage). |
| Extension | MV3, WXT + React + TypeScript; side panel + full-tab compare page. |
| Stores | Zara, H&M, Myntra, Uniqlo: hand-tuned adapters. Generic fallback elsewhere. |
| Judging | Video, extension zip on GitHub Releases, no-install `/demo` replay of real cached results, judge codes (~3 live try-ons each, ~30 credits reserved). **No Chrome Web Store listing** (decided Dec 20): the extension stays a local, unpacked install. |
| Card model | Groq `qwen/qwen3.8-27b` (switched from Claude on Dec 20 at the owner's request): image input plus strict JSON-schema output. |
| Assumption | Sized for one developer. More people means polish lands earlier, not more features. |
| Any-site fallback | **Deferred to a stretch slot** (decided Dec 20): the four stores are the demo. Revisit on Day 8+ only if everything else is polished; it needs per-site permission prompts. |
| Polish (Dec 22) | Brand pass (FitCheck mark: a T-shirt with a check, on the gold accent; wordmark; favicon) and a before/after slider in the full-screen view. A **mobile app was declined**: mobile browsers can't run the extension, shopping apps can't be read, judges can't easily install one, and it would take 3–4 of the 9 days. Mobile goes on the roadmap slide ("share to FitCheck from shopping apps"). |

## 1. Pitch and 5-second hook

- **Pitch line:** "FitCheck — try on across stores, decide in one place. Built on Clothsy AI."
- **Hook frame:**
  - Three product pages (Zara, H&M, Uniqlo) cut to the compare page.
  - The page shows all three items on the shopper.
  - The verdict reads "Pick H&M because …", with cited reasons.
- **Why it isn't a wrapper:**
  - A cross-store rail and a background try-on queue.
  - Cited Decision Cards and a verdict.
  - A credit-safe proxy with caching.
  - Privacy by design.
- **Impact slide:**
  - It replaces "bracketing" (buy several, return most).
  - Every FitCheck try-on happens on a store with no Clothsy integration. Opt-in, aggregate demand could become a merchant lead channel for Clothsy.

## 2. Architecture

```
Retail page (Zara / H&M / Myntra / Uniqlo)
  └─ content script: detect product → Shadow-DOM "Try on" button
       └─ message → service worker: open side panel; fetch garment image (host permissions);
                     WebP/AVIF → JPEG ≤1600 px on OffscreenCanvas
Side panel + compare page (React)
  └─ HTTPS + install token → web/ API (Vercel route handlers)
        ├─ Supabase Postgres (installs, images, jobs, cache, cards) + Storage (results private, garments)
        ├─ Clothsy API: POST /images, POST /tryons, GET /tryons/{id}, GET /account
        └─ Groq API: Decision Card, verdict
```

**Rules:**
- Retailer data only ever comes from the shopper's browser, so the backend never fetches retailer sites.
- API keys exist only on the server.
- The shopper's photo exists only on the device.

**Layout (pnpm workspace):**
- `extension/` (WXT):
  - `entrypoints/background.ts`
  - `entrypoints/content/` with `adapters/{zara,hm,myntra,uniqlo,generic}.ts`
  - `entrypoints/sidepanel/`
  - `entrypoints/compare/`
  - `lib/`
- `web/` (Next.js):
  - `app/(site)/` for landing, privacy, demo and judges pages
  - `app/api/v1/` route handlers
  - `lib/clothsy/{live,mock}.ts`
  - `lib/tryon-service.ts`
  - `lib/cards.ts`
  - `supabase/migrations/`
- `shared/contract.ts`: zod schemas for the API, used by both packages.

## 3. Key flows

1. **Onboarding (side panel):**
   - Consent checkboxes: 18+, "this is my photo or I have permission", "previews are AI-generated".
   - Photo picker with guidance: full-length, facing the camera, one person, plain background.
   - Canvas re-encode to JPEG ≤1600 px, which strips EXIF/GPS. The photo is stored in IndexedDB.
   - Then `POST /install`, then `POST /person`.
2. **Detect:**
   - The adapter returns `{store, productId, color, title, price, currency, images[], snippets[]}`.
   - Extraction order: JSON-LD, then OpenGraph, then per-store selectors. Per-store rules from the Day 1 spikes: [day1-spikes.md](day1-spikes.md#findings-for-the-store-adapters-day-34).
   - Re-scan when the URL changes (href poll + debounced MutationObserver).
   - Take the largest `srcset` candidate and ignore images under 500 px. The user can pick the garment shot from the gallery strip.
   - Other sites: deferred (see Decisions). If built, a "Try on from this page" button requests that site's permission, then the shopper clicks the garment photo.
3. **Garment:**
   - The service worker fetches the image, then `createImageBitmap`, then encodes a JPEG on an OffscreenCanvas (q≈0.85, ≤1600 px, ≤1.5 MB).
   - It sends the JPEG to `POST /garment` with key = `store:productId:color`, falling back to a sha256 of the bytes.
   - The server stores the garment JPEG and uploads it to Clothsy.
   - Pre-upload on hover (uploads are free).
4. **Try-on:**
   - `POST /tryons`: a cache hit returns at once. On a miss, check the quota and credit floor.
   - Call Clothsy `POST /tryons` with `personImageId`, `garmentImageId`, `title` (≤120 chars), `consent: true`, and `Idempotency-Key = sha256(personImageId|garmentImageId)`.
   - The panel polls `GET /tryons/:id` every 2.5 s.
   - The server polls Clothsy for a job no more often than every max(3 s, pending jobs × 1 s), to stay under 60 per minute.
   - On success: copy the bytes to Storage and write the cache row.
   - The client gives up after 3 min, but the job stays resumable.
   - `PERSON_EXPIRED`: the panel re-uploads the photo from IndexedDB and retries.
5. **Rail and compare:**
   - The queue shows an elapsed timer and "rendered in Xs".
   - The toolbar badge counts unseen results.
   - Up to 3 pins persist in `chrome.storage`.
   - "Compare" opens a full-tab page: 3 large columns, the cards and the verdict. The side panel is too narrow for 3-up.
6. **Cards:** generated while the try-on renders (§7).

## 4. API (`web/app/api/v1`, errors are `{ error, code }`)

| Route | Purpose |
|---|---|
| `POST /install` | Consent version and time → install token (stored hashed) |
| `POST /person` | Multipart photo → Clothsy upload → `{personHash, expiresAt}` |
| `POST /garment` | Multipart garment + key + title → Storage + Clothsy upload |
| `POST /tryons` | Start, or serve from cache → `{jobId, status, resultUrl?, cached}` |
| `GET /tryons/:id` | Coalesced status → `{status, resultUrl?, message?, latencyMs}` |
| `POST /cards` | Decision Card for one product (cached) |
| `POST /verdict` | Pick among 2–3 pinned items (cached) |
| `POST /redeem` | Judge code → more live try-ons |
| `GET /me`, `DELETE /me` | Quota and mode; purge my rows and stored results |

Extra codes beyond Clothsy's: `QUOTA_EXCEEDED`, `PERSON_EXPIRED`, `DEMO_MODE`.

The API sends no CORS headers for web origins. The extension reaches it through `host_permissions` (check this on Day 1).

## 5. Data (Supabase)

**Tables:**
- `installs` (token_hash, consent_version, consent_at, live_remaining, is_judge)
- `person_images` (install_id, person_hash, clothsy_image_id, expires_at)
- `garment_images` (garment_key, storage_path, clothsy_image_id, expires_at)
- `tryon_jobs` (install_id, person_hash, garment_key, clothsy_id, status, message, last_polled_at, latency_ms, mode)
- `tryon_cache` (person_hash, garment_key → storage_path)
- `cards` (cache_key, kind, payload jsonb, model, prompt_version)
- `redemptions` (install_id, code)

**Storage and access:**
- Results live in a private bucket.
- Signed URLs (valid 1 h) go only to installs that uploaded that `person_hash`.
- RLS is on with no policies, so only the server (service role) can read or write.
- ID columns are `text`, because Clothsy IDs run about 162 chars.

## 6. Clothsy integration

- **Client interface:** `ClothsyClient` (`uploadImage`, `createTryon`, `getTryon`, `getAccount`) has two implementations.
  - `live` uses the official `clothsy-ai` SDK if it allows setting `Idempotency-Key` and creating a try-on without polling; otherwise a thin fetch client.
  - `mock` is the other implementation.
- **`CLOTHSY_MODE` values:**
  - `mock` (default): the same shapes, statuses and error codes as live, 8–25 s latency, and a watermarked placeholder image. Fixtures trigger errors.
  - `live`.
  - `replay`: never spends credits. It serves cache hits, otherwise a labelled demo preview.
- **Auto-switch:** the server moves to `replay` when `GET /account` credits drop to the floor (checked at most once a minute).
- **Error UX:**
  - 422 `PERSON_PHOTO_REJECTED` → photo tips.
  - 422 `GARMENT_REJECTED` → pick another image.
  - 402 → demo-mode banner.
  - 429 → honour `Retry-After`.
- **Fallback for plain JPEG/PNG CDNs:** `garmentImageUrl`.

## 7. Decision Card and verdict (Groq)

- **Card input:** product title, store, price (sent as one more numbered snippet so it can be cited), page snippets `S1…` (≤30, ≤6k chars, read by the content script when Try on is pressed), and the garment photo when it was uploaded.
- **Verdict input:** the 2–3 cards as text, labelled A, B, C. No photos: the cards' IMG signals carry colour and style.
- **Output (strict JSON schema):**
  - card = `summary`, `signals[{topic: fabric|fit|care|returns|price|style|other, text, tone: plus|neutral|watch, sources[]}]`, `unknowns[]`.
  - verdict = `pick` (A/B/C or none, mapped to a garment key), `headline`, `reasons[{text, sources: ["B:S2"]}]`, `tradeoffs[]`.
- **Honesty rules:**
  - No scores or percentages. The try-on can't show true fit, and the cards say so.
  - The server drops any line citing a source that wasn't sent (IMG only when a photo was). A verdict with no valid reason picks nothing.
  - A fact a card doesn't mention is "not stated", never "lacking".
  - Only page text and the garment photo reach the model: never the shopper's photo or a try-on.
- **Model:** `qwen/qwen3.8-27b` on Groq, `GROQ_MODEL` to change it. It's the one model on the key with both image input and strict JSON-schema output.
- **Token budget (free tier):** 7,000 input tokens a minute; an image counts ~2,048. A card with its photo uses ~2,300, so cards go one at a time and verdicts are text-only. On 429 the API returns `Retry-After` and the extension waits.
- **Caching:** by content hash (cards: garment key, title, price, snippets; verdicts: the items and their cards), plus `PROMPT_VERSION` (bump it when prompts change). Table `decision_cards` (migration 0003).
- **Modes:** `CARD_MODE=live` (default when `GROQ_API_KEY` is set) or `mock` (labelled placeholder cards).
- **Credentials:** `GROQ_API_KEY` in `web/.env.local`, and in Vercel's env for the deploy.
- **Live check:** `GROQ_LIVE=1 pnpm --filter web exec vitest run lib/cards/groq.live.test.ts` (sends test product text and the fixture garment only).

## 8. Credits, abuse and judging

- **Live quota per install:**
  - Default 0 on the public build: cache hits and labelled demo previews only.
  - A judge code adds 3.
  - The owner's install is allowlisted.
- **Protections:**
  - Global `CREDIT_FLOOR`: 30 until judging, and judge installs bypass it.
  - Rate limits per install and per IP.
- **Budget, if 100 credits:** smoke 8 · debugging 12 · demo set 25 · video retakes 10 · judging 30 · buffer 15.
- **Budget, if only 20:** smoke 4 · demo set 10 · judging 6. Ask support@fabricvton.com for hackathon credits.
- **Active budget (Dec 20):** the key works and shows **20 credits** with `scope: account`, so the 20-credit budget applies. Those credits are shared with Clothsy's web Playground: don't run Playground try-ons.
- **Live smoke test (Dec 20): 4/4 rendered** (Zara, H&M, Myntra, Uniqlo), median 15.2 s, slowest 20.4 s, from Try on to stored result. **16 credits left:** demo set 10, judging 6.
- **Judging kit:**
  - The zip on GitHub Releases, installed with Load unpacked (steps on `/judges`).
  - `/demo` replay built from real cached results.
  - A `/judges` page with codes and steps.
  - A daily Vercel cron pings Supabase so the free project doesn't pause during judging.

## 9. Extension manifest

- **`permissions`:** `sidePanel`, `storage`, `alarms` (background status checks). No `<all_urls>` and no `webNavigation`.
- **`host_permissions`:** the 4 stores, their image CDNs and the API domain.
  - Candidates to verify on Day 1: `www.zara.com` + `static.zara.net`, `www2.hm.com` + `image.hm.com`, `www.myntra.com` + `assets.myntassets.com`, `www.uniqlo.com` + `image.uniqlo.com`.
- **`content_scripts`:** the 4 store domains. Regional sites share these hosts.

## 10. Trust and compliance

- A logged consent gate.
- The photo stays on the device, with EXIF stripped.
- A visible "AI-generated preview" badge on every result.
- Clothsy bytes are served unmodified, so their IPTC/XMP AI label survives. The label is burned into any image we re-encode.
- A "Delete my data" button.
- A privacy page: Clothsy keeps uploads for up to 90 days per its Terms; our cache lasts until the user deletes it.
- Mock output is never shown as real.

## 11. Schedule (target dates; Dec 24–25 may run light)

| Day | Date | Deliverable |
|---|---|---|
| 1 | Dec 20 | Docs; Clothsy key (self-serve) + `GET /account` credit check; scaffold workspace; Supabase project; spikes ↓ |
| 2 | Dec 21 | Clothsy client (mock + live), migrations, API routes, try-on service + tests; mock end-to-end via curl |
| 3 | Dec 22 | Onboarding; Zara + H&M adapters; Try-on button; panel queue + polling; mock end-to-end in Chrome |
| 4 | Dec 23 | Myntra + Uniqlo adapters; photo picker; rail + compare page; badge (any-site fallback deferred) |
| 5 | Dec 24 | Live smoke test (≤8 credits, 2 per store); latency log; quota, floor and judge codes |
| 6 | Dec 25 | Decision Card + verdict, validator, caching |
| 7 | Dec 26 | Companion site (landing, privacy, judges); delete-my-data; **GitHub repo + first Vercel deploy** (the backend runs locally until then) |
| 8 | Dec 27 | Design polish, error states, labels, accessibility |
| 9 | Dec 28 | Generate demo set live → `/demo` replay |
| 10 | Dec 29 | Record and edit video; README with diagram; Devpost draft |
| 11 | Dec 30 | Buffer; test in a clean Chrome profile; GitHub release; judge codes |
| — | Dec 31 | Submit early (confirm timezone) |

**Day-1 spikes (each is go/no-go):**
- (a) `sidePanel.open()` called straight from the injected button's message.
- (b) The service worker can fetch and decode each store's CDN images.
- (c) JSON-LD is present on each store, and how the store behaves as a single-page app.
- (d) The Clothsy key works and shows its credit count.

## 12. Demo video (2 min)

- 0:00: hook frame.
- 0:05: onboarding (consent, on-device photo).
- 0:20: Try on at Zara, keep browsing H&M, Myntra and Uniqlo while the queue renders, with an honest "~20 s later" cut.
- 1:05: compare page, cards, and a verdict with citations.
- 1:35: trust (AI label, delete, re-opening costs 0 credits thanks to the cache, measured latency).
- 1:50: impact and call to action.

Include at least one live render with no cut.

## 13. Risks

| Risk | Mitigation |
|---|---|
| Key late or only 20 credits | Build in mock mode first; self-serve key on Day 1; budget for 20 |
| `sidePanel.open` fails from the page button | Fall back to a toolbar click |
| Store CDN blocks the fetch or decoding fails | Screenshot crop; `garmentImageUrl` for plain JPEG/PNG |
| Judges won't sideload the zip | Video + `/demo` replay need no install |
| First deploy surfaces surprises late | Deploy on Day 7, leaving Days 8–11 to fix them |
| Each Supabase round trip from a laptop takes 220–690 ms (measured Dec 20), and a status poll makes ~4 | Run the Vercel functions in the Supabase project's region (Day 7) |
| Vercel 4.5 MB request-body limit | Extension compresses to ≤1.5 MB |
| Poll 429s | Coalescing + `Retry-After` |
| Supabase free project pauses | Daily cron |

## 14. Verification strategy

- **Vitest (web):**
  - A cache hit makes zero Clothsy calls.
  - `Idempotency-Key` is deterministic.
  - Polls are coalesced.
  - Quota, floor and judge-code logic.
  - Error mapping.
  - The mock matches the response shapes in the docs.
  - The card validator drops uncited lines.
- **Vitest (extension):**
  - Adapters against trimmed HTML fixtures for each store.
  - Image normaliser size and quality bounds.
- **Manual end-to-end in a clean Chrome profile:** mock first, then 1 live try-on per store.
- **Pre-submit checks:**
  - Grep the built zip for `clothsy_live_`, `sk-ant-` and `service_role`.
  - The AI badge appears on every result surface.
  - Delete-my-data removes the rows and Storage objects.
  - The credit floor switches to replay.

## Sources

- Clothsy API docs: https://clothsyai.fabricvton.com/docs/api (errors and limits: `/docs/api/errors`, AI label: `/docs/api/ai-label`)
- Clothsy for Chrome privacy policy: https://clothsyai.fabricvton.com/extension-privacy
- Clothsy Terms: https://clothsyai.fabricvton.com/tos
- Devpost rules: https://hackthefashion-global-26.devpost.com/rules (read through search snippets; direct fetch was blocked)
