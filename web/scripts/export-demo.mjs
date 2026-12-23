// Turns a file exported from the extension (docs/demo-set.md) into the /demo page's data and images:
//   pnpm --filter web export:demo ~/Downloads/fitcheck-demo.json
// Reads only the fields below, spends no credits, and saves Clothsy's image bytes unmodified so their
// embedded AI label survives.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { displayTitle, formatPrice, storeName } from '../../extension/lib/format.ts';

const IMAGES = resolve(import.meta.dirname, '../public/demo');
const DATA = resolve(import.meta.dirname, '../app/demo/demo.json');
const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const file = process.argv[2];
if (!file) fail('Usage: pnpm --filter web export:demo <file exported from the extension>');
// pnpm runs scripts from web/, so resolve a relative path from where the command was typed.
const { person, pins, items, verdicts } = JSON.parse(await readFile(resolve(process.env.INIT_CWD ?? '.', file), 'utf8'));

// Only real try-ons made with this photo: a mock placeholder must never be shown as a result.
const usable = items
  .filter((item) => item.status === 'success' && item.mode === 'live' && item.personHash === person.personHash)
  .sort((a, b) => a.addedAt - b.addedAt);
for (const item of items.filter((item) => !usable.includes(item))) {
  console.log(`skipped  ${item.product.title} (${item.mode === 'mock' ? 'mock' : item.status !== 'success' ? item.status : 'made with another photo'})`);
}
if (!usable.length) fail('No live try-ons in this file. Nothing was changed.');

const comparedKeys = pins.filter((key) => usable.some((item) => item.garmentKey === key));
const verdict = Object.entries(verdicts).findLast(([key]) => key.startsWith(`${comparedKeys.join('|')}#`))?.[1];
if (comparedKeys.length < 2 || !verdict) {
  fail('Pin 2–3 live try-ons, open Compare until the pick appears, then export again. Nothing was changed.');
}

// Download everything before touching the current demo, so a failure leaves it as it was.
const images = await Promise.all(
  usable.map(async (item, i) => {
    const res = await fetch(item.resultUrl);
    if (!res.ok) fail(`Image links have expired (HTTP ${res.status}). Open the side panel, then export again. Nothing was changed.`);
    const extension = EXTENSIONS[res.headers.get('content-type')];
    if (!extension) fail(`Unexpected image type ${res.headers.get('content-type')}. Nothing was changed.`);
    return { name: `${i + 1}-${item.product.store}.${extension}`, bytes: Buffer.from(await res.arrayBuffer()) };
  }),
);

await rm(IMAGES, { recursive: true, force: true });
await mkdir(IMAGES, { recursive: true });
await writeFile(`${IMAGES}/person.jpg`, Buffer.from(person.photo.split(',')[1], 'base64'));
for (const { name, bytes } of images) await writeFile(`${IMAGES}/${name}`, bytes);

const demo = {
  recordedAt: new Date(usable.at(-1).addedAt).toLocaleDateString('en-CA'),
  person: '/demo/person.jpg',
  items: usable.map((item, i) => ({
    key: item.garmentKey,
    store: storeName(item.product.store),
    title: displayTitle(item.product.title),
    price: item.product.price ? formatPrice(item.product.price, item.product.currency) : null,
    url: item.product.url,
    image: `/demo/${images[i].name}`,
    latencyMs: item.latencyMs ?? null,
    card: item.card
      ? { summary: item.card.summary, signals: item.card.signals.map(({ text, tone }) => ({ text, tone })), unknowns: item.card.unknowns }
      : null,
  })),
  compare: { keys: comparedKeys, pick: verdict.pick, headline: verdict.headline, reasons: verdict.reasons.map((reason) => reason.text) },
};
await writeFile(DATA, `${JSON.stringify(demo, null, 2)}\n`);
console.log(`\n${usable.length} try-ons saved to web/public/demo and web/app/demo/demo.json, ${comparedKeys.length} compared.`);
console.log('Look at every image before committing: this page is public.');
