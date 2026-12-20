import type { MeResponse } from '@fitcheck/shared/contract';
import { useEffect, useState } from 'react';
import type { Person, RailItem } from '@/lib/storage';

interface RailProps {
  items: RailItem[];
  person: Person;
  me?: MeResponse;
  onRetry(item: RailItem): void;
  onCheckAgain(item: RailItem): void;
  onRemove(item: RailItem): void;
  onChangePhoto(): void;
}

const STORE_NAMES: Record<string, string> = { zara: 'Zara', hm: 'H&M', myntra: 'Myntra', uniqlo: 'Uniqlo' };

export function Rail({ items, person, me, onRetry, onCheckAgain, onRemove, onChangePhoto }: RailProps) {
  const [now, setNow] = useState(Date.now());
  const rendering = items.some((item) => item.status === 'pending' || item.status === 'preparing');
  useEffect(() => {
    if (!rendering) return;
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [rendering]);

  return (
    <main className="rail">
      <header className="top">
        <img className="me" src={person.photo} alt="Your photo" />
        <div className="grow">
          <h1>FitCheck</h1>
          <p className="muted">Your fitting room</p>
        </div>
        {me?.mode === 'mock' && (
          <span className="chip mock" title="Results are watermarked placeholders, not real try-ons">
            Mock mode
          </span>
        )}
        <button type="button" className="link" onClick={onChangePhoto}>
          Change photo
        </button>
      </header>

      {items.length === 0 ? (
        <p className="empty">Open a product on Zara, H&amp;M, Myntra or Uniqlo and press Try on.</p>
      ) : (
        <ul className="items">
          {items.map((item) => (
            <ItemCard
              key={item.garmentKey}
              item={item}
              now={now}
              onRetry={() => onRetry(item)}
              onCheckAgain={() => onCheckAgain(item)}
              onRemove={() => onRemove(item)}
            />
          ))}
        </ul>
      )}

      <p className="caution">Try-ons are AI-generated previews. Fit, colour and drape may differ from the real garment.</p>
    </main>
  );
}

function ItemCard({
  item,
  now,
  onRetry,
  onCheckAgain,
  onRemove,
}: {
  item: RailItem;
  now: number;
  onRetry(): void;
  onCheckAgain(): void;
  onRemove(): void;
}) {
  const { product } = item;
  const done = item.status === 'success' && !!item.resultUrl;
  const broken = item.status === 'error' || item.status === 'failed';
  const seconds = Math.max(0, Math.round((now - item.addedAt) / 1000));
  const overlay = {
    'needs-photo': 'Waiting for your photo',
    preparing: 'Preparing…',
    pending: `Rendering… ${seconds} s`,
    success: 'Loading…',
    failed: "Couldn't render",
    error: "Couldn't render",
  }[item.status];

  return (
    <li className={`card ${item.status}`}>
      <div className="frame">
        {done ? (
          <>
            <img src={item.resultUrl} alt={`You wearing ${product.title} (AI-generated preview)`} />
            <span className="badge ai">AI-generated preview</span>
            {item.mode === 'mock' && <span className="badge mock">Mock</span>}
          </>
        ) : (
          <>
            <img className="garment" src={item.imageUrl} alt={product.title} />
            <div className={`overlay ${item.status === 'pending' || item.status === 'preparing' ? 'busy' : ''}`}>
              {overlay}
            </div>
          </>
        )}
      </div>
      <div className="info">
        <p className="title">{product.title}</p>
        <p className="muted">
          {STORE_NAMES[product.store] ?? product.store}
          {product.price ? ` · ${formatPrice(product.price, product.currency)}` : ''}
        </p>
        {done && (
          <p className="muted small">
            {item.cached
              ? 'From your saved try-ons: no credit used'
              : item.latencyMs
                ? `Rendered in ${(item.latencyMs / 1000).toFixed(1)} s`
                : ''}
          </p>
        )}
        {broken && <p className="error small">{item.message}</p>}
        <div className="actions">
          <a href={product.url} target="_blank" rel="noreferrer">
            Open product
          </a>
          {item.errorCode === 'TIMEOUT' ? (
            <button type="button" onClick={onCheckAgain}>
              Check again
            </button>
          ) : (
            broken && (
              <button type="button" onClick={onRetry}>
                Retry
              </button>
            )
          )}
          <button type="button" className="link" onClick={onRemove}>
            Remove
          </button>
        </div>
      </div>
    </li>
  );
}

function formatPrice(amount: string, currency?: string): string {
  const value = Number(amount);
  if (!currency || Number.isNaN(value)) return currency ? `${amount} ${currency}` : amount;
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value);
  } catch {
    return `${amount} ${currency}`;
  }
}
