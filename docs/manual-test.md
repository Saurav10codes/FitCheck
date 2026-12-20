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
| 4 | Choose a full-length photo, press **Use this photo** | The fitting room shows your photo in the header, a **Mock mode** chip, and the Zara item rendering with a timer. |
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
