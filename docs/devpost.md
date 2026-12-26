# Devpost submission draft

This file is public. The judge code goes only in Devpost's private testing instructions, never here.

## Name

FitCheck

## Elevator pitch

Try on clothes from Zara, H&M, Myntra and Uniqlo right on their product pages, then compare them side by side and see which one the evidence favours.

## Inspiration

Virtual try-on usually lives inside one store. Shoppers don't. They keep a tab open for each store, picture each item on themselves, and compare from memory. A try-on answers "how does this look on me?", but not "which of these three should I buy?" We built FitCheck for the second question.

## What it does

FitCheck is a Chrome extension that works on the stores' own product pages.

- **Try on where you shop.** Press Try on at Zara, H&M, Myntra or Uniqlo. Keep browsing while Clothsy AI renders it on your photo.
- **Get the facts, not a score.** Each item gets a decision card drawn from its product page: what's in its favour, what to watch for, and what the page doesn't say.
- **Compare across stores.** Pin two or three items to see them side by side on you. FitCheck picks one and says why, or says there isn't enough evidence to pick.

You can see real results without installing anything: https://fitcheck-hackthefashion.vercel.app/demo

## How we built it

The extension uses WXT, React and TypeScript on Manifest V3. It reads the product from the page, converts the garment photo to JPEG, and sends both to our API.

The API is a Next.js app on Vercel, with Supabase for jobs, saved results and images. It calls Clothsy to upload images, start try-ons and follow their progress. Before spending a credit it looks for a saved result and checks the install's quota. Every start carries an idempotency key, so a retry never pays twice.

Decision cards come from a Qwen vision model on Groq. It must cite the page text or garment photo behind each line, and our server drops lines whose source doesn't exist. The shopper's photo and try-ons are never sent to that model.

## Challenges we ran into

- **Every store is different.** Uniqlo swaps colours without reloading the page, so our first versions tried on the wrong colour. We now read the page at the moment you press the button.
- **Credits are scarce.** We built a full mock mode first, so nearly all development cost nothing. Mock results are watermarked and never shown as real.
- **AI fills gaps.** An early verdict praised a jacket's "weather resistance", which no product page mentioned. We tightened the rules so it repeats what the pages state and names what they leave out.
- **Deleting data properly.** We found that deleting one install could break saved results another install shared. We wrote a test that reproduced it, then fixed it.

## Accomplishments that we're proud of

- Six out of six timed live try-ons succeeded across all four stores, with a median of about 15 seconds.
- The shopper's face, pose and background stay the same in our demo try-ons, so a before/after slider lines up.
- The store pages needed no integration. FitCheck works on them as they are.
- FitCheck can say "I don't know". When the pages don't support a pick, it doesn't make one.

## What we learned

The try-on gets attention, but the comparison is what helps someone decide. We also learned to treat a language model's output as a claim to check, not an answer to display.

## What's next

- Share a product to FitCheck from shopping apps on a phone.
- More stores, with the shopper's permission for each site.
- With consent, anonymous totals of what people try on, so stores can see demand for try-on before they add it.

## Built with

clothsy-ai, chrome-extension, wxt, react, typescript, next.js, vercel, supabase, postgresql, groq, qwen, tailwindcss, zod

## Links

- Site: https://fitcheck-hackthefashion.vercel.app
- Demo: https://fitcheck-hackthefashion.vercel.app/demo
- Code: https://github.com/Saurav10codes/FitCheck
- Video: _add the link_

## Testing instructions (private field)

> Fastest look, nothing to install: https://fitcheck-hackthefashion.vercel.app/demo
>
> To try it on yourself, in Chrome on a computer: follow https://fitcheck-hackthefashion.vercel.app/judges. Your access code is **[paste the judge code here]**. It gives 3 live try-ons and works on two computers.

## Images

1. The compare page with three stores (from the video session), as the cover.
2. The before/after slider.
3. A decision card in the side panel, next to the store page.
