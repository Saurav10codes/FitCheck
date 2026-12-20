import { collectImageCandidates, findJsonLdProducts, readOpenGraph, storeFromHost } from '@/lib/detect';
import type { Message, PageReport } from '@/lib/messages';
import { mountSpikeButton } from './spike-button';

export default defineContentScript({
  // Spike build: wildcard subdomains cover every regional site of the four stores.
  matches: ['https://*.zara.com/*', 'https://*.hm.com/*', 'https://*.myntra.com/*', 'https://*.uniqlo.com/*'],
  main(ctx) {
    let urlChanges = 0;
    let staleJsonLd: boolean | null = null;
    let previous: { path: string; productKey?: string } | null = null;

    const scan = (): PageReport => {
      const started = performance.now();
      const jsonLdProducts = findJsonLdProducts(document);
      const productKey = jsonLdProducts[0]?.sku ?? jsonLdProducts[0]?.name;
      const path = location.pathname;
      // Spike (c): after a client-side navigation, does JSON-LD still describe the old product?
      if (previous && previous.path !== path && productKey && previous.productKey) {
        staleJsonLd = previous.productKey === productKey;
      }
      previous = { path, productKey };
      return {
        url: location.href,
        store: storeFromHost(location.hostname),
        scannedAt: new Date().toISOString(),
        jsonLdProducts,
        openGraph: readOpenGraph(document),
        candidates: collectImageCandidates(document, location.href).slice(0, 8),
        spa: { urlChanges, staleJsonLd },
        scanMs: Math.round(performance.now() - started),
      };
    };

    const publish = (): PageReport => {
      const report = scan();
      browser.runtime.sendMessage({ type: 'PAGE_REPORT', report } satisfies Message).catch(() => {
        // The extension was reloaded; this old content script can no longer reach it.
      });
      return report;
    };

    mountSpikeButton(ctx);
    publish();

    ctx.addEventListener(window, 'wxt:locationchange', () => {
      urlChanges++;
      // Give the single-page app time to render the new product before scanning.
      ctx.setTimeout(publish, 1200);
    });

    browser.runtime.onMessage.addListener((message: Message, _sender, sendResponse) => {
      if (message.type !== 'RESCAN') return false;
      sendResponse(publish());
      return false;
    });
  },
});
