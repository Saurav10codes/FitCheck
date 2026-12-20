import { api } from './api';
import { fetchGarmentJpeg } from './image';
import { dataUrlToBlob, storage } from './storage';
import type { FlowDeps } from './tryon-flow';

/** The real dependencies of the try-on flow, shared by the background and the side panel. */
export const flowDeps: FlowDeps = {
  api,
  getSession: storage.getSession,
  getPerson: storage.getPerson,
  setPerson: (person) => storage.setPerson(person),
  photoBlob: (person) => dataUrlToBlob(person.photo),
  fetchGarment: fetchGarmentJpeg,
  // A card is about the product, not one try-on run: keep it when a poll or a re-run rewrites the item.
  saveItem: async (item) => {
    const stored = item.card ? undefined : await storage.getItem(item.garmentKey);
    await storage.saveItem(stored?.card ? { ...item, card: stored.card } : item);
  },
  now: Date.now,
};
