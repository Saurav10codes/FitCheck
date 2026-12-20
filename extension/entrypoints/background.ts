import { checkApi } from '@/lib/api-check';
import { normalizeToJpeg } from '@/lib/image';
import { PANEL_OPEN_KEY, reportKey, type ImageFetchResult, type Message, type PanelOpenEvent } from '@/lib/messages';

export default defineBackground(() => {
  browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);

  browser.runtime.onMessage.addListener((message: Message, sender, sendResponse) => {
    switch (message.type) {
      case 'OPEN_PANEL': {
        const windowId = sender.tab?.windowId;
        if (windowId === undefined) return false;
        // open() must run before any await: Chrome only honours it inside the click's user gesture.
        // windowId opens the window-wide panel, so it stays open while the shopper switches stores.
        browser.sidePanel
          .open({ windowId })
          .then(
            () => recordPanelOpen({ ok: true }),
            (error: unknown) => recordPanelOpen({ ok: false, error: String(error) }),
          )
          .then(sendResponse);
        return true;
      }
      case 'PAGE_REPORT': {
        const tabId = sender.tab?.id;
        if (tabId !== undefined) void browser.storage.session.set({ [reportKey(tabId)]: message.report });
        return false;
      }
      case 'FETCH_IMAGES':
        void Promise.all(message.urls.slice(0, 3).map(fetchAndNormalize)).then(sendResponse);
        return true;
      case 'CHECK_API':
        void checkApi('background').then(sendResponse);
        return true;
      default:
        return false;
    }
  });

  browser.tabs.onRemoved.addListener((tabId) => {
    void browser.storage.session.remove(reportKey(tabId));
  });
});

async function recordPanelOpen(result: { ok: boolean; error?: string }): Promise<PanelOpenEvent> {
  const event: PanelOpenEvent = { via: 'page-button', at: new Date().toISOString(), ...result };
  await browser.storage.session.set({ [PANEL_OPEN_KEY]: event });
  return event;
}

/** Spike (b): fetch a garment image from the shopper's browser and convert it the way Clothsy needs. */
async function fetchAndNormalize(url: string): Promise<ImageFetchResult> {
  const started = performance.now();
  const ms = () => Math.round(performance.now() - started);
  try {
    const res = await fetch(url, { credentials: 'omit' });
    const response = { status: res.status, contentType: res.headers.get('content-type'), redirected: res.redirected };
    if (!res.ok) return { url, ok: false, ms: ms(), ...response, error: `HTTP ${res.status}` };
    const input = await res.blob();
    const image = await normalizeToJpeg(input);
    return {
      url,
      ok: true,
      ms: ms(),
      ...response,
      inputBytes: input.size,
      source: { width: image.sourceWidth, height: image.sourceHeight },
      output: { width: image.width, height: image.height, bytes: image.blob.size, quality: image.quality },
    };
  } catch (error) {
    return { url, ok: false, ms: ms(), error: error instanceof Error ? error.message : String(error) };
  }
}
