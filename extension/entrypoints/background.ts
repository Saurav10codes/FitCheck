import type { Product } from '@/lib/adapters';
import { BACKGROUND_POLL_ALARM, refreshBadge, startBackgroundPolling } from '@/lib/badge';
import { flowDeps } from '@/lib/flow-deps';
import type { Message, TryOnAck } from '@/lib/messages';
import { storage } from '@/lib/storage';
import { pollItem, runTryOn } from '@/lib/tryon-flow';

export default defineBackground(() => {
  // Fallback when the in-page button isn't there: the toolbar icon opens the panel.
  browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);

  browser.runtime.onMessage.addListener((message: Message, sender, sendResponse: (ack: TryOnAck) => void) => {
    if (message.type !== 'TRY_ON') return false;
    const windowId = sender.tab?.windowId;
    // open() must run before any await: Chrome only honours it inside the click's user gesture.
    // windowId opens the window-wide panel, so it stays open while the shopper switches stores.
    const opened = windowId === undefined ? Promise.resolve() : browser.sidePanel.open({ windowId });
    void startIfNew(message.product, message.imageUrl).then(startBackgroundPolling);
    opened.then(
      () => sendResponse({ ok: true }),
      (error: unknown) => sendResponse({ ok: false, error: String(error) }),
    );
    return true;
  });

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === BACKGROUND_POLL_ALARM) void pollInBackground();
  });
});

/** A second click on an item that is rendering or done just reopens the panel. */
async function startIfNew(product: Product, imageUrl?: string) {
  const existing = await storage.getItem(product.garmentKey);
  const busyOrDone = existing && ['preparing', 'pending', 'success'].includes(existing.status);
  if (busyOrDone && (!imageUrl || existing.imageUrl === imageUrl)) return;
  await runTryOn(flowDeps, product, imageUrl);
}

async function pollInBackground() {
  for (const item of await storage.listItems()) {
    if (item.status === 'pending') await pollItem(flowDeps, item);
  }
  await refreshBadge();
  const rendering = (await storage.listItems()).some((item) => item.status === 'pending' || item.status === 'preparing');
  if (!rendering) await browser.alarms.clear(BACKGROUND_POLL_ALARM);
}
