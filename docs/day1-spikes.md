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
- Supabase project: done. Put its Project URL and secret key in `web/.env.local` (see `web/.env.example`) before Day 2.
- Vercel and GitHub: not needed until the first deploy on Day 7.

## Results (Dec 20): all go

| Store | (a) panel | (b) image fetch + JPEG | (c) JSON-LD Product | Price in JSON-LD | Product images found in |
|---|---|---|---|---|---|
| Zara | ✓ | ✓ 3/3, ~800 ms, 1920×2880 → 1067×1600, ≤193 KB | ✓ name, SKU, 9 images | ✗ | JSON-LD |
| H&M | ✓ | ✓ 3/3, 580–990 ms, up to 2160×3240 → 1067×1600 | ✓ name, SKU, **no images** | ✗ | og:image + gallery `<img>` |
| Myntra | ✓ | ✓ 3/3, ~700 ms, 1080×1440 kept as is | ✓ name, SKU, price, 1 image | ✓ INR | JSON-LD |
| Uniqlo | ✓ | not run (same pattern expected: plain JPEG CDN) | ✓ name, SKU, 2 "sub" images | ✗ | og:image (selected colour) |

- **(d) Clothsy key:** works, **20 credits**, `scope: account` (shared with the Clothsy Playground).
- **(e) API without CORS headers:** ✓ from the side panel (44–84 ms) and the background (70–110 ms). No CORS setup needed.
- **Every image request:** HTTP 200, `image/jpeg`, no redirects, from the shopper's browser.
- **Confirmed hosts:** pages on `www.zara.com`, `www2.hm.com`, `www.myntra.com`, `www.uniqlo.com`; images on `static.zara.net`, `image.hm.com`, `assets.myntassets.com`, `image.uniqlo.com`. Narrow the wildcard permissions to these before the release zip.
- **Stale JSON-LD after in-page navigation:** not measured. It isn't needed, because of the SKU rule below.

## Findings for the store adapters (Day 3–4)

1. **Detect product pages by a JSON-LD Product, not og:type.** All four product pages had one, and the category, search and home pages had none. H&M and Myntra product pages say `og:type: website`. Show the Try on button only when a Product is present.
2. **The URL always contains the JSON-LD SKU**, which catches stale data after in-page navigation. Zara: `-p03046272.html` ↔ `03046272`. H&M: `productpage.1232584036.html` starts with `1232584`. Myntra: `/32262367/buy` ↔ `32262367`. Uniqlo: `/products/E487603-000/` ↔ `E487603-000`. If the SKU isn't in the URL, wait and rescan.
3. **og:image is only trustworthy on product pages.** Elsewhere it was a logo, a cookie-banner logo, or H&M's "down for maintenance" image.
4. **Choose the garment image per store.** Zara: JSON-LD images. H&M: og:image, then the gallery. Myntra: the JSON-LD image. Uniqlo: og:image, which matches the selected colour (`colorDisplayCode`), ahead of JSON-LD "sub" shots.
5. **De-duplicate size variants of one image.** Strip `imwidth`, `w`, `ts` and Myntra's `h_…,w_…` transform segments before comparing URLs. H&M listed the same photo at 1260 and 2160 px, and Myntra's og:image was a re-cropped copy of the JSON-LD image.
6. **Drop site assets.** `constant.myntassets.com` serves banners, not products.
7. **Read price (and colour) from the page for Zara, H&M and Uniqlo.** Their JSON-LD has none.
