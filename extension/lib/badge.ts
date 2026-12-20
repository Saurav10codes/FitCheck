import { storage } from './storage';

/** Background status checks while the panel may be closed. 30 s is Chrome's shortest alarm period. */
export const BACKGROUND_POLL_ALARM = 'poll-tryons';

/** The toolbar badge counts finished try-ons the shopper hasn't seen in the panel yet. */
export async function refreshBadge(): Promise<void> {
  const unseen = (await storage.listItems()).filter((item) => item.status === 'success' && !item.seen).length;
  await browser.action.setBadgeBackgroundColor({ color: '#111111' });
  await browser.action.setBadgeText({ text: unseen > 0 ? String(unseen) : '' });
}

/** Keeps checking rendering items every 30 s, so results arrive (and the badge counts them) with the panel closed. */
export function startBackgroundPolling(): Promise<void> {
  return browser.alarms.create(BACKGROUND_POLL_ALARM, { periodInMinutes: 0.5 });
}
