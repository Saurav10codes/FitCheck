import type { DecisionCard, Verdict } from '@fitcheck/shared/contract';
import type { Product } from './adapters';

/** chrome.storage.local layout. The photo never leaves the device except to make try-ons. */
export interface Session {
  installId: string;
  token: string;
}

export interface Person {
  personHash: string;
  /** The normalized JPEG as a data URL (≤1.5 MB): shown in the panel, re-uploaded when Clothsy's copy expires. */
  photo: string;
}

export type ItemStatus = 'needs-photo' | 'preparing' | 'pending' | 'success' | 'failed' | 'error';

export interface RailItem {
  garmentKey: string;
  product: Product;
  /** The garment photo sent for the try-on. */
  imageUrl: string;
  status: ItemStatus;
  addedAt: number;
  jobId?: string;
  mode?: 'mock' | 'live';
  cached?: boolean;
  resultUrl?: string;
  /** When the signed resultUrl was issued (it is valid for 1 hour). */
  resultUrlAt?: number;
  latencyMs?: number;
  errorCode?: string;
  message?: string;
  /** The shopper has seen this result in the panel (drives the toolbar badge). */
  seen?: boolean;
  /** Which photo made the try-on: the before/after slider shows only when it is still the current photo. */
  personHash?: string;
  /** The Decision Card: about the product, so it survives re-running the try-on. */
  card?: DecisionCard;
  /** The card couldn't be written (not retried automatically). */
  cardFailed?: boolean;
}

/** Most items the compare page shows side by side. */
export const MAX_PINS = 3;

const SESSION_KEY = 'session';
const PERSON_KEY = 'person';
const PINS_KEY = 'pins';
const ITEM_PREFIX = 'item:';
const VERDICT_PREFIX = 'verdict:';

const get = async <T>(key: string): Promise<T | undefined> => (await browser.storage.local.get(key))[key] as T | undefined;

export const storage = {
  getSession: () => get<Session>(SESSION_KEY),
  setSession: (session: Session) => browser.storage.local.set({ [SESSION_KEY]: session }),
  getPerson: () => get<Person>(PERSON_KEY),
  setPerson: (person: Person) => browser.storage.local.set({ [PERSON_KEY]: person }),
  removePerson: () => browser.storage.local.remove(PERSON_KEY),

  // Pins live apart from items: re-running a try-on rewrites its item but must not unpin it.
  getPins: async () => (await get<string[]>(PINS_KEY)) ?? [],
  setPins: (garmentKeys: string[]) => browser.storage.local.set({ [PINS_KEY]: garmentKeys.slice(0, MAX_PINS) }),

  getVerdict: (key: string) => get<Verdict>(VERDICT_PREFIX + key),
  setVerdict: (key: string, verdict: Verdict) => browser.storage.local.set({ [VERDICT_PREFIX + key]: verdict }),

  getItem: (garmentKey: string) => get<RailItem>(ITEM_PREFIX + garmentKey),
  // One key per item, so the background and the panel never overwrite each other's items.
  saveItem: (item: RailItem) => browser.storage.local.set({ [ITEM_PREFIX + item.garmentKey]: item }),
  removeItem: (garmentKey: string) => browser.storage.local.remove(ITEM_PREFIX + garmentKey),
  async listItems(): Promise<RailItem[]> {
    const all = await browser.storage.local.get(null);
    return Object.entries(all)
      .filter(([key]) => key.startsWith(ITEM_PREFIX))
      .map(([, item]) => item as RailItem)
      .sort((a, b) => b.addedAt - a.addedAt);
  },
};

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  return (await fetch(dataUrl)).blob();
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the image'));
    reader.readAsDataURL(blob);
  });
}
