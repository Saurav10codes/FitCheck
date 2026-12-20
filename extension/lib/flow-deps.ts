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
  saveItem: (item) => storage.saveItem(item),
  now: Date.now,
};
