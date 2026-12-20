import { useEffect, useRef, useState } from 'react';
import { flowDeps } from '@/lib/flow-deps';
import { formatPrice, storeName } from '@/lib/format';
import { type RailItem, storage } from '@/lib/storage';
import { needsFreshResultUrl, pollItem } from '@/lib/tryon-flow';

/** Full-tab, side-by-side view of the pinned try-ons (the side panel is too narrow for three). */
export default function Compare() {
  const [items, setItems] = useState<RailItem[]>([]);
  const [pins, setPins] = useState<string[]>([]);
  const refreshing = useRef(new Set<string>());

  useEffect(() => {
    const load = async () => {
      const [nextItems, nextPins] = await Promise.all([storage.listItems(), storage.getPins()]);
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

  // This tab may stay open past the 1-hour life of a signed result link.
  useEffect(() => {
    for (const item of pinned) {
      if (!needsFreshResultUrl(item, Date.now()) || refreshing.current.has(item.garmentKey)) continue;
      refreshing.current.add(item.garmentKey);
      void pollItem(flowDeps, item).finally(() => refreshing.current.delete(item.garmentKey));
    }
  });

  return (
    <main>
      <header>
        <h1>FitCheck · Compare</h1>
        <p className="muted">Try-ons are AI-generated previews. Fit, colour and drape may differ from the real garment.</p>
      </header>
      {pinned.length < 2 ? (
        <p className="empty">Pin two or three finished try-ons in the FitCheck side panel to compare them here.</p>
      ) : (
        <ol className="columns" style={{ gridTemplateColumns: `repeat(${pinned.length}, minmax(0, 1fr))` }}>
          {pinned.map((item) => (
            <li key={item.garmentKey} className="column">
              <div className="frame">
                <img src={item.resultUrl} alt={`You wearing ${item.product.title} (AI-generated preview)`} />
                <span className="badge ai">AI-generated preview</span>
                {item.mode === 'mock' && <span className="badge mock">Mock</span>}
              </div>
              <h2>{item.product.title}</h2>
              <p className="muted">
                {storeName(item.product.store)}
                {item.product.price ? ` · ${formatPrice(item.product.price, item.product.currency)}` : ''}
              </p>
              <div className="actions">
                <a href={item.product.url} target="_blank" rel="noreferrer">
                  Open product
                </a>
                <button
                  type="button"
                  className="link"
                  onClick={() => void storage.setPins(pins.filter((key) => key !== item.garmentKey))}
                >
                  Unpin
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
