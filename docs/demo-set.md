# Demo set (Day 9)

Real try-ons for the video and the no-install `/demo` page. The shopper is an AI-generated person (`demo-image.png`, kept out of git), never a real one.

**Credits:** 16 left. 8 for this set, 2 for a live render in the video, 6 for judges. The owner code skips the credit floor, so nothing stops you at 8: count them.

## 1. Set up

1. `web/.env.local`: `CLOTHSY_MODE=live`, owner code allowance `:10`. Restart `pnpm dev:web`.
2. Reload FitCheck in `chrome://extensions`. Set it up with `demo-image.png`.
3. Redeem the owner code. The header must say **10 uses left**, not **Mock mode**.

## 2. Make the try-ons

- Menswear, one category (jackets or overshirts), two per store: Zara, H&M, Myntra, Uniqlo.
- Before pressing Try on, prefer products whose photos include the garment alone. Each new photo of an item is another credit.
- Do one first and check it: face kept, garment right, slider lined up. Stop and look into it if not.
- Wait for each decision card. Pin the best three from different stores, open **Compare** and wait for the pick.

## 3. Export

On the Compare tab, press F12, open **Console**, paste this and press Enter (Chrome may ask you to type `allow pasting` first). It saves `fitcheck-demo.json`, without the session token:

```js
chrome.storage.local.get(null).then((all) => {
  const pick = (prefix) => Object.entries(all).filter(([key]) => key.startsWith(prefix));
  const data = {
    person: all.person,
    pins: all.pins ?? [],
    items: pick('item:').map(([, item]) => item),
    verdicts: Object.fromEntries(pick('verdict:').map(([key, value]) => [key.slice('verdict:'.length), value])),
  };
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  link.download = 'fitcheck-demo.json';
  link.click();
});
```

Within the hour (image links expire):

```
pnpm --filter web export:demo ~/Downloads/fitcheck-demo.json
```

Check every image on http://localhost:3210/demo, set `CLOTHSY_MODE=mock` again, then commit `web/public/demo` and `web/app/demo/demo.json`. 

**Result (Dec 24):** kept at two Zara jackets, by choice. 12 credits left. The verdict was regenerated from the same cards with prompt `card-v3`, because the first one claimed things neither page states.
