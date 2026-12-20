# Day 1 spikes

_Date: 2026-12-20. Each spike is go/no-go for the plan in [PLAN.md](PLAN.md) (§11). Spikes (a), (b), (c) and (e) run in the extension's side panel; (d) is a script._

## Setup (once)

1. From the repo root: `pnpm install`.
2. Start the API: `pnpm dev:web`. Opening http://localhost:3000/api/v1/health should show JSON.
3. Build the extension: `pnpm --filter extension build`.
4. In your normal Chrome profile, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose `extension/.output/chrome-mv3`. Pin the FitCheck icon.
   After each rebuild, press the reload icon on the FitCheck card, then reload the store tabs.

Use your normal profile, not a fresh one: that is how real shoppers' browsers look to the stores.

## The spikes

| Spike | How | Pass |
|---|---|---|
| (a) Side panel opens from the page | On a product page of each store, click the black **Try on · FitCheck** button (bottom right). Then switch to another store tab. | The panel opens and section (a) says "Opened from the page button". It stays open on the other tab. |
| (b) Garment image fetch and conversion | In section (b), press **Fetch + convert top 3**. | At least one OK row per store, with a JPEG of at most 1600 px on the long side and 1.5 MB. |
| (c) Product detection and in-page navigation | Read section (c). Then go from one product to another without a full reload (for example a "you may also like" item) and wait 2 seconds. | JSON-LD or og:image finds the product, the image candidates are real product photos, "URL changes" goes up, and "Stale JSON-LD" says **no**. |
| (d) Clothsy key | Put `CLOTHSY_API_KEY=...` in `web/.env.local`, then run `pnpm --filter web check:clothsy`. | It prints your credit balance. The call is free and starts no try-on. |
| (e) API without CORS headers | With `pnpm dev:web` running, press **Check API** in section (e). | Both rows (side panel and background) show HTTP 200. |

What a failure means:

- **(a) fails:** the toolbar icon opens the panel instead. That fallback is already wired.
- **(b) fails for a host:** the Result column says why. It is either a missing host permission (tell me the host) or a CDN that refuses the fetch, for which the fallback is a screenshot crop.
- **(c) shows "Stale JSON-LD: yes":** that store keeps the previous product's data after in-page navigation, so its adapter must read the page instead of JSON-LD.

## Account setup (you)

- Create the Clothsy API key at https://app.clothsyai.fabricvton.com/api-keys, then run spike (d).
- Register as a Chrome Web Store developer ($5). The listing is due Dec 26, and account checks can take a while.
- Create a free Supabase project and a Vercel project for `web/`. Day 2 needs their keys in `web/.env.local`.

## Report back

On one product page per store, press **Copy report** in the panel and paste the four reports into the chat, with the output of (d). Or fill in this table:

| Store | (a) panel | (b) images OK | (c) JSON-LD product | (c) stale after navigation | Notes |
|---|---|---|---|---|---|
| Zara | | | | | |
| H&M | | | | | |
| Myntra | | | | | |
| Uniqlo | | | | | |

(d) credits: **20, scope `account`** (checked Dec 20; shared with the Clothsy Playground) · (e) side panel / background: ___
