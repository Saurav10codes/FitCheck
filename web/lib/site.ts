/** Public links, set at build time on Vercel (docs/deploy.md). Absent until the repository exists. */
export const GITHUB_URL = process.env.NEXT_PUBLIC_GITHUB_URL;
export const RELEASES_URL = GITHUB_URL ? `${GITHUB_URL}/releases/latest` : undefined;

export const STORES = ['Zara', 'H&M', 'Myntra', 'Uniqlo'];

/** What really happens to the shopper's photo: the same facts the extension shows at consent. */
export const PHOTO_FACTS = [
  "It stays on your device. FitCheck's server keeps only an ID for it and a fingerprint (hash) of the file.",
  'It goes to Clothsy AI only to make try-ons. Clothsy deletes uploads within 90 days.',
  "It's never sent to the AI that writes decision cards.",
  'Finished try-ons are saved, so reopening one is free. "Delete my data" in the extension removes them.',
];
