# FitCheck

**Try on across stores. Decide in one place.**

FitCheck is a Chrome extension that shows clothes from Zara, H&M, Myntra and Uniqlo on you, right on their product pages. Pin two or three, even from different stores, and it compares them side by side using what each product page says. Try-ons are made by [Clothsy AI](https://clothsyai.fabricvton.com).

**[See the recorded demo](https://fitcheck-hackthefashion.vercel.app/demo)** (nothing to install) · **[Get the extension](https://github.com/Saurav10codes/FitCheck/releases/latest)** · **[Guide for judges](https://fitcheck-hackthefashion.vercel.app/judges)**

| Original photo | Overshirt, AI-generated preview | Bomber jacket, AI-generated preview |
|---|---|---|
| ![Shopper in a green jacket](web/public/demo/person.jpg) | ![The same shopper wearing a brown leather effect overshirt](web/public/demo/1-zara.jpg) | ![The same shopper wearing a black hooded bomber jacket](web/public/demo/2-zara.jpg) |

_Real Clothsy try-ons made with the extension on Zara product pages. The shopper isn't a real person: their photo is AI-generated._

## How it works

1. **Try on.** Press **Try on** on a product page and keep browsing while it renders in the side panel.
2. **Read the decision card.** Each item gets a short card drawn from its product page: what's in its favour, what to watch for, and what the page doesn't say.
3. **Compare.** Pin two or three try-ons to see them side by side with FitCheck's pick and the reasons. If the pages don't give enough evidence, it picks nothing.

In our six timed live try-ons across the four stores, all six succeeded. The median was about 15 seconds and the slowest 20.4.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Shopper's browser"]
    Page["Store product page<br/>Try on button"]
    Worker["Service worker<br/>fetches garment photo, converts to JPEG"]
    Panel["Side panel and compare page<br/>keeps the shopper's photo"]
  end
  subgraph Vercel["Next.js API on Vercel"]
    TryOns["Try-on service<br/>cache, quota, credit reserve"]
    Cards["Card service<br/>drops lines without a valid source"]
  end
  Page --> Worker
  Worker --> Panel
  Worker --> TryOns
  Panel --> TryOns
  Panel --> Cards
  TryOns -->|"photo + garment"| Clothsy["Clothsy AI<br/>try-ons"]
  TryOns <--> Supabase["Supabase<br/>jobs, cache, result images"]
  Cards <--> Supabase
  Cards -->|"page text + garment photo"| Groq["Groq<br/>Qwen vision model"]
```

- **Store data comes only from the shopper's browser.** The server never fetches a store's pages or images.
- **Credits are protected.** The server checks for a saved result first, then the install's quota and the credit reserve. Each start carries an idempotency key, so a retry can't pay twice, and failed try-ons are refunded.
- **Cards have to show evidence.** The model must cite the page text or garment photo behind each line, and the server drops any line whose source doesn't exist.
- **API keys stay on the server.** The extension holds only a token for its own install.

## Privacy

- FitCheck's server never stores the shopper's photo. It passes the photo to Clothsy to make try-ons and keeps only an ID and a hash.
- The photo and the try-ons are never sent to the model that writes the cards.
- Consent (18 or older, own photo or permission, AI previews understood) comes before any upload.
- Every try-on is labelled "AI-generated preview", and Clothsy's embedded AI label is left intact.
- **Delete my data** removes everything FitCheck stores about the shopper. Clothsy's terms keep uploads for up to 90 days.

[Full privacy details](https://fitcheck-hackthefashion.vercel.app/privacy)

## Run it locally

You need Node 22.18 or newer, pnpm 11, Chrome, and a free Supabase project. Mock mode is the default and spends no Clothsy credits.

```sh
pnpm install
cp web/.env.example web/.env.local   # add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
```

1. Run the three files in `web/supabase/migrations/`, in order, in the Supabase SQL Editor.
2. Start the API and site with `pnpm dev:web` (http://localhost:3210).
3. Build the extension with `pnpm --filter extension build`.
4. In `chrome://extensions`, turn on **Developer mode**, press **Load unpacked** and choose `extension/.output/chrome-mv3`.

For real try-ons, set `CLOTHSY_API_KEY` and `CLOTHSY_MODE=live`, and give your install an access code through `JUDGE_CODES`. For real decision cards, set `GROQ_API_KEY`.

Run the checks with `pnpm test`, `pnpm typecheck` and `pnpm lint`.

## Project layout

| Folder | What's in it |
|---|---|
| `extension/` | Chrome extension (Manifest V3): WXT, React, TypeScript |
| `web/` | Site and API: Next.js, Supabase |
| `shared/` | API contract used by both (Zod) |
| `docs/` | Plan, deploy runbook, manual test checklist |

## Limits

- A try-on shows how something looks, not whether it fits. Fit, colour and drape may differ from the real garment.
- It works on product pages of the four stores, in Chrome on a computer.
- Live try-ons need an access code, because each one uses a paid Clothsy credit.

Built for HackTheFashion Global'26, Try-On Commerce track. FitCheck isn't affiliated with the stores it works on.
