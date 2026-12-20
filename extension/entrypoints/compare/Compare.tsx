import type { Verdict } from '@fitcheck/shared/contract';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { DecisionCardView, SourceChip, sourceText } from '@/components/DecisionCardView';
import { Lightbox } from '@/components/Lightbox';
import { api, ApiError } from '@/lib/api';
import { fetchCard, fetchVerdict, verdictKey } from '@/lib/cards-flow';
import { flowDeps } from '@/lib/flow-deps';
import { displayTitle, formatPrice, storeName } from '@/lib/format';
import { type RailItem, type Session, storage } from '@/lib/storage';
import { needsFreshResultUrl, pollItem } from '@/lib/tryon-flow';

const LETTERS = ['A', 'B', 'C'];

type VerdictState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; verdict: Verdict }
  | { status: 'error'; message: string };

/** Full-tab, side-by-side view of the pinned try-ons with FitCheck's verdict. */
export default function Compare() {
  const [session, setSession] = useState<Session>();
  const [items, setItems] = useState<RailItem[]>([]);
  const [pins, setPins] = useState<string[]>([]);
  const [verdict, setVerdict] = useState<VerdictState>({ status: 'idle' });
  const [zoomed, setZoomed] = useState<RailItem>();
  const refreshing = useRef(new Set<string>());
  const busy = useRef(false);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    const load = async () => {
      const [nextSession, nextItems, nextPins] = await Promise.all([storage.getSession(), storage.listItems(), storage.getPins()]);
      setSession(nextSession);
      setItems(nextItems);
      setPins(nextPins);
    };
    void load();
    const onChanged = (_changes: unknown, area: string) => {
      if (area === 'local') void load();
    };
    browser.storage.onChanged.addListener(onChanged);
    return () => browser.storage.onChanged.removeListener(onChanged);
  }, []);

  const pinned = pins
    .map((key) => items.find((item) => item.garmentKey === key))
    .filter((item): item is RailItem => item?.status === 'success');
  const key = verdictKey(pinned);

  // This tab may stay open past the 1-hour life of a signed result link.
  useEffect(() => {
    for (const item of pinned) {
      if (!needsFreshResultUrl(item, Date.now()) || refreshing.current.has(item.garmentKey)) continue;
      refreshing.current.add(item.garmentKey);
      void pollItem(flowDeps, item).finally(() => refreshing.current.delete(item.garmentKey));
    }
  });

  // Missing cards first (one at a time), then the verdict once every pinned item has one.
  useEffect(() => {
    if (!session || pinned.length < 2 || busy.current) return;
    const waitAndRetry = (seconds: number) => setTimeout(() => setRetryTick((tick) => tick + 1), seconds * 1000);
    const missing = pinned.find((item) => !item.card && !item.cardFailed);
    busy.current = true;
    if (missing) {
      void fetchCard(api, session, missing)
        .then(({ retryAfterSeconds }) => retryAfterSeconds && waitAndRetry(retryAfterSeconds))
        .finally(() => (busy.current = false));
      return;
    }
    const withCards = pinned.filter((item) => item.card);
    if (withCards.length < 2) {
      busy.current = false;
      return;
    }
    setVerdict({ status: 'loading' });
    void fetchVerdict(api, session, withCards)
      .then((result) => setVerdict({ status: 'done', verdict: result }))
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.code === 'RATE_LIMITED') {
          setVerdict({ status: 'loading' });
          waitAndRetry(error.retryAfterSeconds ?? 15);
        } else {
          setVerdict({ status: 'error', message: error instanceof Error ? error.message : String(error) });
        }
      })
      .finally(() => (busy.current = false));
    // Re-run when the set of pinned items or their cards change.
  }, [session, key, retryTick]);

  const pickedKey = verdict.status === 'done' ? verdict.verdict.pick : null;

  return (
    <main>
      <header>
        <h1>FitCheck · Compare</h1>
        {pinned.length >= 2 && <p className="lede">{lede(pinned)}</p>}
        <p className="muted">Try-ons are AI-generated previews. Fit, colour and drape may differ from the real garment.</p>
      </header>

      {pinned.length < 2 ? (
        <p className="empty">Pin two or three finished try-ons in the FitCheck side panel to compare them here.</p>
      ) : (
        <>
          <VerdictBox state={verdict} items={pinned} />
          {/* Each column spans the same rows, so titles, prices and cards line up across items. */}
          <ol className="columns" style={{ '--count': pinned.length } as CSSProperties}>
            {pinned.map((item, i) => (
              <li key={item.garmentKey} className="column" data-picked={item.garmentKey === pickedKey || undefined}>
                <div className="column-head">
                  <span className="letter">{LETTERS[i]}</span>
                  <span className="store">{storeName(item.product.store)}</span>
                  {item.garmentKey === pickedKey && <span className="pick-badge">FitCheck's pick</span>}
                </div>
                <button type="button" className="frame" aria-label="Show the try-on full size" onClick={() => setZoomed(item)}>
                  <img src={item.resultUrl} alt={`You wearing ${item.product.title} (AI-generated preview)`} />
                  <span className="badge ai">AI-generated preview</span>
                  {item.mode === 'mock' && <span className="badge mock">Mock</span>}
                </button>
                <h2>{displayTitle(item.product.title)}</h2>
                <p className={item.product.price ? 'price' : 'price missing'}>
                  {item.product.price ? formatPrice(item.product.price, item.product.currency) : 'Price not shown'}
                </p>
                <div className="card-cell">
                  {item.card ? (
                    <>
                      <p className="summary">{item.card.summary}</p>
                      <DecisionCardView card={item.card} snippets={item.product.snippets} />
                    </>
                  ) : (
                    <p className="muted">{item.cardFailed ? 'Decision card unavailable.' : 'Reading the product page…'}</p>
                  )}
                </div>
                <div className="actions">
                  <a href={item.product.url} target="_blank" rel="noreferrer">
                    Open on {storeName(item.product.store)} ↗
                  </a>
                  <button
                    type="button"
                    className="link"
                    onClick={() => void storage.setPins(pins.filter((pin) => pin !== item.garmentKey))}
                  >
                    Unpin
                  </button>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}

      {zoomed?.resultUrl && (
        <Lightbox
          src={zoomed.resultUrl}
          alt={`You wearing ${zoomed.product.title} (AI-generated preview)`}
          mock={zoomed.mode === 'mock'}
          onClose={() => setZoomed(undefined)}
        />
      )}
    </main>
  );
}

function VerdictBox({ state, items }: { state: VerdictState; items: RailItem[] }) {
  if (state.status === 'idle') return null;
  if (state.status === 'loading') {
    return (
      <section className="verdict waiting" aria-live="polite">
        <p className="muted">Weighing the decision cards…</p>
      </section>
    );
  }
  if (state.status === 'error') {
    return (
      <section className="verdict waiting" role="alert">
        <p className="error">Couldn't weigh these items: {state.message}</p>
      </section>
    );
  }
  const { verdict } = state;
  const pickIndex = items.findIndex((item) => item.garmentKey === verdict.pick);
  const pick = items[pickIndex];
  // "B:S2" → item B, source S2; the chip shows the exact page text on hover.
  const chip = (ref: string) => {
    const [letter = '', source = ''] = ref.split(':');
    const item = items[LETTERS.indexOf(letter)];
    return <SourceChip key={ref} label={`${letter} · ${source}`} title={sourceText(source, item?.product.snippets)} />;
  };
  return (
    <section className="verdict">
      <p className="eyebrow">FitCheck's take{verdict.model === 'mock' ? ' (mock)' : ''}</p>
      {pick ? (
        <p className="pick-line">
          <span className="letter">{LETTERS[pickIndex]}</span>
          <strong>{displayTitle(pick.product.title)}</strong>
          <span className="muted">· {storeName(pick.product.store)}</span>
        </p>
      ) : (
        <p className="pick-line muted">No clear pick</p>
      )}
      <h2>{verdict.headline}</h2>
      {verdict.reasons.length > 0 && (
        <ul>
          {verdict.reasons.map((reason, i) => (
            <li key={i}>
              {reason.text} {reason.sources.map(chip)}
            </li>
          ))}
        </ul>
      )}
      {verdict.tradeoffs.length > 0 && <p className="muted">Trade-offs: {verdict.tradeoffs.join(' ')}</p>}
      <p className="fine">Based only on what the product pages say. The try-on can't show true fit.</p>
    </section>
  );
}

/** "3 try-ons from Zara, H&M and Uniqlo" */
function lede(items: RailItem[]): string {
  const stores = [...new Set(items.map((item) => storeName(item.product.store)))];
  const list = stores.length > 1 ? `${stores.slice(0, -1).join(', ')} and ${stores.at(-1)}` : stores[0];
  return `${items.length} try-ons from ${list}`;
}
