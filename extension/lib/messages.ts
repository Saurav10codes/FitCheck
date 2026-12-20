import type { ImageCandidate, JsonLdProduct, Store } from './detect';

export interface PageReport {
  url: string;
  store: Store | null;
  scannedAt: string;
  scanMs: number;
  jsonLdProducts: JsonLdProduct[];
  openGraph: Record<string, string>;
  candidates: ImageCandidate[];
  spa: {
    urlChanges: number;
    /** true when the URL changed but JSON-LD still describes the previous product; null until measured. */
    staleJsonLd: boolean | null;
  };
}

export interface PanelOpenEvent {
  via: 'page-button';
  at: string;
  ok: boolean;
  error?: string;
}

export interface ImageFetchResult {
  url: string;
  ok: boolean;
  ms: number;
  status?: number;
  contentType?: string | null;
  redirected?: boolean;
  inputBytes?: number;
  source?: { width: number; height: number };
  output?: { width: number; height: number; bytes: number; quality: number };
  error?: string;
}

export interface ApiCheckResult {
  from: 'sidepanel' | 'background';
  ok: boolean;
  ms: number;
  status?: number;
  body?: unknown;
  error?: string;
}

export type Message =
  | { type: 'OPEN_PANEL' }
  | { type: 'PAGE_REPORT'; report: PageReport }
  | { type: 'RESCAN' }
  | { type: 'FETCH_IMAGES'; urls: string[] }
  | { type: 'CHECK_API' };

/** storage.session keys */
export const reportKey = (tabId: number) => `report:${tabId}`;
export const PANEL_OPEN_KEY = 'panelOpen';
