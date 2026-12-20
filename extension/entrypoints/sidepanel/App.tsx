import { useEffect, useState } from 'react';
import { checkApi } from '@/lib/api-check';
import {
  PANEL_OPEN_KEY,
  reportKey,
  type ApiCheckResult,
  type ImageFetchResult,
  type Message,
  type PageReport,
  type PanelOpenEvent,
} from '@/lib/messages';

type Task = 'rescan' | 'images' | 'api';

async function activeTabId(): Promise<number | undefined> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab?.id;
}

const kb = (bytes?: number) => (bytes === undefined ? '–' : `${Math.round(bytes / 1024)} KB`);
const clock = (iso: string) => new Date(iso).toLocaleTimeString();

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

/** Day-1 spike dashboard (docs/day1-spikes.md). Follows the active tab. */
export default function App() {
  const [tabId, setTabId] = useState<number>();
  const [report, setReport] = useState<PageReport | null>(null);
  const [panelOpen, setPanelOpen] = useState<PanelOpenEvent | null>(null);
  const [images, setImages] = useState<ImageFetchResult[] | null>(null);
  const [api, setApi] = useState<ApiCheckResult[] | null>(null);
  const [busy, setBusy] = useState<Task | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    const refresh = async () => {
      const id = await activeTabId();
      const keys = id === undefined ? [PANEL_OPEN_KEY] : [PANEL_OPEN_KEY, reportKey(id)];
      const stored = await browser.storage.session.get(keys);
      setTabId(id);
      setReport(id === undefined ? null : ((stored[reportKey(id)] as PageReport | undefined) ?? null));
      setPanelOpen((stored[PANEL_OPEN_KEY] as PanelOpenEvent | undefined) ?? null);
    };
    const onStorageChanged = (_changes: unknown, area: string) => {
      if (area === 'session') void refresh();
    };
    const onTabActivated = () => {
      setImages(null);
      void refresh();
    };
    void refresh();
    browser.storage.onChanged.addListener(onStorageChanged);
    browser.tabs.onActivated.addListener(onTabActivated);
    return () => {
      browser.storage.onChanged.removeListener(onStorageChanged);
      browser.tabs.onActivated.removeListener(onTabActivated);
    };
  }, []);

  const run = async (task: Task, work: () => Promise<void>) => {
    setBusy(task);
    try {
      await work();
    } finally {
      setBusy(null);
    }
  };

  const rescan = () =>
    run('rescan', async () => {
      if (tabId === undefined) return;
      // The content script publishes a fresh report; storage.onChanged picks it up.
      await browser.tabs.sendMessage(tabId, { type: 'RESCAN' } satisfies Message).catch(() => undefined);
    });

  const testImages = () =>
    run('images', async () => {
      const urls = report?.candidates.slice(0, 3).map((candidate) => candidate.url) ?? [];
      if (urls.length === 0) return;
      setImages((await browser.runtime.sendMessage({ type: 'FETCH_IMAGES', urls } satisfies Message)) as ImageFetchResult[]);
    });

  const testApi = () =>
    run('api', async () => {
      const [fromPanel, fromBackground] = await Promise.all([
        checkApi('sidepanel'),
        browser.runtime.sendMessage({ type: 'CHECK_API' } satisfies Message) as Promise<ApiCheckResult>,
      ]);
      setApi([fromPanel, fromBackground]);
    });

  const reportJson = JSON.stringify({ panelOpen, report, images, api }, null, 2);
  const copyReport = async () => {
    try {
      await navigator.clipboard.writeText(reportJson);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
    setTimeout(() => setCopyState('idle'), 2000);
  };

  const product = report?.jsonLdProducts[0];

  return (
    <main>
      <header>
        <h1>FitCheck</h1>
        <p className="muted">Day 1 spikes · steps in docs/day1-spikes.md</p>
      </header>

      <section>
        <h2>(a) Side panel from the page button</h2>
        {panelOpen ? (
          <p className={panelOpen.ok ? 'pass' : 'fail'}>
            {panelOpen.ok ? 'Opened' : `Failed: ${panelOpen.error}`} from the page button at {clock(panelOpen.at)}
          </p>
        ) : (
          <p className="muted">Not opened from a page button yet. Click “Try on · FitCheck” on a store page.</p>
        )}
        <p className="muted">Then switch to another store tab: the panel should stay open.</p>
      </section>

      <section>
        <h2>(c) Product detection</h2>
        {report ? (
          <>
            <dl>
              <dt>Store</dt>
              <dd>{report.store ?? 'unknown'}</dd>
              <dt>Scanned</dt>
              <dd>
                {clock(report.scannedAt)} ({report.scanMs} ms)
              </dd>
              <dt>JSON-LD</dt>
              <dd>
                {report.jsonLdProducts.length} product(s)
                {product &&
                  ` · ${product.name ?? '(no name)'} · sku ${product.sku ?? '–'} · ${product.price ?? '–'} ${product.currency ?? ''} · ${product.images.length} image(s)`}
              </dd>
              <dt>og:image</dt>
              <dd>{report.openGraph['og:image'] ? 'yes' : 'no'}</dd>
              <dt>URL changes</dt>
              <dd>{report.spa.urlChanges}</dd>
              <dt>Stale JSON-LD</dt>
              <dd>{report.spa.staleJsonLd === null ? 'not measured yet' : report.spa.staleJsonLd ? 'yes' : 'no'}</dd>
            </dl>
            <h3>Image candidates</h3>
            {report.candidates.length === 0 ? (
              <p className="fail">None found.</p>
            ) : (
              <ol className="candidates">
                {report.candidates.map((candidate) => (
                  <li key={candidate.url} title={candidate.url}>
                    {candidate.host}{' '}
                    <span className="muted">
                      {candidate.source} · {candidate.width ? `${candidate.width}px` : 'width unknown'}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </>
        ) : (
          <p className="muted">No report for this tab yet. Open a Zara, H&amp;M, Myntra or Uniqlo product page.</p>
        )}
        <button type="button" onClick={rescan} disabled={busy !== null || tabId === undefined}>
          {busy === 'rescan' ? 'Scanning…' : 'Rescan'}
        </button>
      </section>

      <section>
        <h2>(b) Image fetch and JPEG conversion</h2>
        <button type="button" onClick={testImages} disabled={busy !== null || !report?.candidates.length}>
          {busy === 'images' ? 'Fetching…' : 'Fetch + convert top 3'}
        </button>
        {images && (
          <table>
            <thead>
              <tr>
                <th>Host</th>
                <th>Result</th>
                <th>Input</th>
                <th>JPEG out</th>
                <th>ms</th>
              </tr>
            </thead>
            <tbody>
              {images.map((result) => (
                <tr key={result.url} title={result.url}>
                  <td>{hostOf(result.url)}</td>
                  <td className={result.ok ? 'pass' : 'fail'}>
                    {result.ok ? `OK ${result.contentType ?? ''}` : result.error}
                  </td>
                  <td>{result.source ? `${result.source.width}×${result.source.height}, ${kb(result.inputBytes)}` : '–'}</td>
                  <td>
                    {result.output
                      ? `${result.output.width}×${result.output.height}, ${kb(result.output.bytes)}, q${result.output.quality}`
                      : '–'}
                  </td>
                  <td>{result.ms}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <h2>(e) API without CORS headers</h2>
        <button type="button" onClick={testApi} disabled={busy !== null}>
          {busy === 'api' ? 'Checking…' : 'Check API'}
        </button>
        {api && (
          <ul>
            {api.map((result) => (
              <li key={result.from} className={result.ok ? 'pass' : 'fail'}>
                {result.from}: {result.ok ? `HTTP ${result.status}` : (result.error ?? `HTTP ${result.status}`)} (
                {result.ms} ms)
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer>
        <button type="button" onClick={copyReport}>
          {copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Copy failed, use Raw report' : 'Copy report'}
        </button>
        <details>
          <summary>Raw report</summary>
          <textarea readOnly value={reportJson} rows={12} />
        </details>
      </footer>
    </main>
  );
}
