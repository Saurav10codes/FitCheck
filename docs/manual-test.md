# Manual test: extension in Chrome

_Run after extension changes. Mock mode spends no credits._

## Setup

1. Terminal 1: `CLOTHSY_MODE=mock CLOTHSY_MOCK_LATENCY_MS=8000 pnpm dev:web`. The env vars force mock mode whatever `web/.env.local` says.
2. Terminal 2: `pnpm --filter extension build`, then press reload on the FitCheck card in `chrome://extensions` and reload any open store tabs.
3. To test onboarding from scratch, remove and re-add the unpacked extension (this clears its storage).

## Checklist

| # | Step | Expected |
|---|---|---|
| 1 | Open a Zara product page (URL ends in `-p<digits>.html`) | The **Try on** button appears bottom right. It does **not** appear on category, search or home pages. |
| 2 | Press **Try on** before onboarding | The side panel opens on the consent step. |
| 3 | Tick the three boxes, press **Continue** | The photo step appears and says 1 item will render when the photo is in. |
| 4 | Choose a full-length photo, press **Use this photo** | The fitting room shows your photo in the header, a **Mock mode** label, and the Zara item rendering with a timer. |
| 5 | Wait about 8 s | The item shows the watermarked mock result, an **AI-generated preview** badge, a **Mock** badge and "Rendered in N s". |
| 6 | Open an H&M product page (`productpage.<digits>.html`) and press **Try on** | The panel stays open and the H&M item is added at the top, then renders. |
| 7 | Press **Try on** again on the same H&M product | No duplicate item; the panel just stays open. |
| 8 | On Zara, go to another product without reloading (for example "you may also like") | The button disappears briefly and comes back for the new product; pressing it adds the new product. |
| 9 | Stop `pnpm dev:web`, press **Try on** on a new product | The item shows "Can't reach the FitCheck API" with **Retry**. Restart the server, press **Retry**: it renders. |
| 10 | **Change photo** | Back to the photo step; existing items stay. |
| 11 | Myntra and Uniqlo product pages | The button appears and the try-on renders. |
| 12 | On Uniqlo, pick another colour on the page, then press **Try on** | A new item whose garment photo is in the colour you picked. |
| 13 | On a finished Zara item, press **Other photos** and pick a shot of just the garment | The card is replaced by one using that photo, and it renders. |
| 14 | **Pin to compare** on 2–3 finished items, then **Compare side by side** | A new tab shows them in columns, each with the AI-generated label. **Unpin** removes a column. With 3 pinned, the others can't be pinned. |
| 15 | Press **Try on** on a product you haven't tried yet, then close the side panel with the **×** at its top right. Keep browsing for about 40 s. | The FitCheck icon in Chrome's toolbar (top right; pin it from the puzzle-piece menu if it's hidden) shows a small **1**: the try-on finished while the panel was closed. Click the icon: the panel opens and the **1** disappears. (40 s because, with the panel closed, FitCheck checks every 30 s.) |
| 16 | Press **Try on** on a product, wait for it to render | A **Decision card** line appears under the item (after "Reading the product page…"). Opened, each line has a green +, grey • or orange ! mark and no source tags (no "S1"). No percentages or scores. |
| 17 | Click a finished try-on image | It opens full screen with the **AI-generated preview** label. **×**, Esc or a click outside closes it. |
| 18 | Pin 2–3 items with cards, open **Compare side by side** | Each try-on shows whole, rows (title, price, card lines) line up across columns. **FitCheck's pick** names the item with a one-line reason; **Why** opens the reasons, with no source tags. The picked column is outlined and marked **Pick**. Clicking an image opens it full screen. |
| 19 | At the bottom of the panel, press **Delete my data** and confirm | The panel returns to onboarding. Your try-ons are gone from the panel; on the server, the install, its uploads and its stored images are deleted. |
| 20 | Look at the toolbar and `chrome://extensions` | FitCheck shows its mark (black T-shirt with a check on gold), not a puzzle piece; the Try on button on store pages carries the same mark. |
| 21 | Open a finished try-on full screen (made with your current photo) | A before/after slider: it sweeps once, then dragging (or the arrow keys) reveals your photo on the left and the try-on, labelled **AI-generated preview**, on the right. Items made before you changed photo open as a plain image. |
| 22 | Set up FitCheck, then in Supabase's Table Editor delete your row in `installs` (the server forgets you). Press **Try on** on a product | The panel goes straight back to setup (consent, then photo) with no error. **Delete my data** pressed in that state also clears this browser instead of failing. |
| 23 | With an item still rendering, open a finished try-on full screen with the keyboard (Tab to it, Enter). Press the arrow keys for a few seconds, then Tab, then Escape | The arrow keys keep moving the slider (focus isn't pulled away each second); Tab moves only between the slider and ×; Escape closes and focus returns to the image you opened. |

## Live smoke test (Day 5): spends real credits

Budget: **4 credits**, one try-on per store. The owner access code in `web/.env.local` grants exactly 4 live try-ons, so a fifth attempt is refused instead of charged. Failed try-ons are refunded by Clothsy.

1. Run `web/supabase/migrations/0002_judge_codes.sql` in the Supabase SQL Editor (once).
2. Start the API in live mode: `CLOTHSY_MODE=live pnpm dev:web`.
3. `pnpm --filter extension build`, reload FitCheck in `chrome://extensions` (version **0.5.0**), reload the store tabs.
4. In the panel, **Remove** the old mock cards (a second **Try on** on a product that already has a card is ignored).
5. Open **Have an access code?** at the bottom of the panel and enter the owner code. The header shows how many **uses left** the code gave you.
6. On one product page per store (Zara, H&M, Myntra, Uniqlo), press **Try on** once and wait for the result (Clothsy says most finish in under 30 s). Don't press **Retry** or **Other photos** during the test.
7. Afterwards: `pnpm --filter web latency` (timings per store) and `pnpm --filter web check:clothsy` (should show 16 credits left).

**Result (Dec 20):** 4/4 rendered. Median 15.2 s, slowest 20.4 s (Zara 20.4, H&M 14.4, Myntra 14.9, Uniqlo 15.2). Credits 20 → 16.
