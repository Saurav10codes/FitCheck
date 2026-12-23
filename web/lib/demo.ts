import data from '../app/demo/demo.json';

/** The recorded demo set, written by scripts/export-demo.mjs. */
export interface DemoItem {
  key: string;
  store: string;
  title: string;
  price: string | null;
  url: string;
  image: string;
  latencyMs: number | null;
  card: { summary: string; signals: Array<{ text: string; tone: 'plus' | 'neutral' | 'watch' }>; unknowns: string[] } | null;
}

export interface Demo {
  recordedAt: string;
  person: string;
  items: DemoItem[];
  compare: { keys: string[]; pick: string | null; headline: string; reasons: string[] };
}

export const DEMO = data as Demo;
