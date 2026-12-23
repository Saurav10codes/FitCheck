import { detectProduct } from '@/lib/adapters';
import { collectSnippets } from '@/lib/snippets';
import type { Message, TryOnAck } from '@/lib/messages';
import { mountTryOnButton } from './try-on-button';

export default defineContentScript({
  // Wildcard subdomains cover every regional site; narrowed before the release zip (docs/PLAN.md §9).
  matches: ['https://www.zara.com/*', 'https://www2.hm.com/*', 'https://www.myntra.com/*', 'https://www.uniqlo.com/*'],
  main(ctx) {
    const detect = () => detectProduct(document, location.href);
    // At click time, also read the page facts the Decision Card will cite.
    const detectWithFacts = () => {
      const product = detect();
      return product && { ...product, snippets: collectSnippets(document, product) };
    };
    const button = mountTryOnButton(
      ctx,
      detectWithFacts,
      (product) => browser.runtime.sendMessage({ type: 'TRY_ON', product } satisfies Message) as Promise<TryOnAck>,
    );

    const scan = () => button.setProduct(detect());
    // Single-page stores render the next product (and its JSON-LD) after the URL changes: check a few times.
    const scanSoon = () => {
      for (const delay of [0, 1_000, 3_000]) ctx.setTimeout(scan, delay);
    };
    scanSoon();
    ctx.addEventListener(window, 'wxt:locationchange', () => {
      button.setProduct(null);
      scanSoon();
    });
  },
});
