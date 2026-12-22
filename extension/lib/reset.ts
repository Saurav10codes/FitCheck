import { BACKGROUND_POLL_ALARM, refreshBadge } from './badge';
import { storage } from './storage';

/** Forget everything on this device: session, photo, try-ons, pins. The panel then shows setup. */
export async function resetLocalData(): Promise<void> {
  await browser.alarms.clear(BACKGROUND_POLL_ALARM);
  await browser.storage.local.clear();
  await refreshBadge();
}

/**
 * The server no longer knows the install behind `token` (its data was deleted there), so nothing this
 * device holds can work again. Reset, unless setup already replaced that token.
 */
export async function resetUnknownInstall(token: string): Promise<void> {
  if ((await storage.getSession())?.token === token) await resetLocalData();
}
