import type { MeResponse } from '@fitcheck/shared/contract';
import { useEffect, useState } from 'react';
import { formatPrice, storeName } from '@/lib/format';
import { MAX_PINS, type Person, type RailItem } from '@/lib/storage';

interface RailProps {
  items: RailItem[];
  pins: string[];
  person: Person;
  me?: MeResponse;
  onRetry(item: RailItem): void;
  onCheckAgain(item: RailItem): void;
  onUseImage(item: RailItem, imageUrl: string): void;
  onTogglePin(item: RailItem): void;
  onCompare(): void;
  onRemove(item: RailItem): void;
  onChangePhoto(): void;
}

export function Rail({ items, pins, person, me, onCompare, onChangePhoto, ...actions }: RailProps) {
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

      {pins.length > 0 && (
        <div className="compare-bar">
          <span>
            {pins.length} of {MAX_PINS} pinned
          </span>
          <button type="button" className="primary" disabled={pins.length < 2} onClick={onCompare}>
            Compare side by side
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <p className="empty">Open a product on Zara, H&amp;M, Myntra or Uniqlo and press Try on.</p>
      ) : (
        <ul className="items">
          {items.map((item) => (
            <ItemCard
              key={item.garmentKey}
              item={item}
              now={now}
              pinned={pins.includes(item.garmentKey)}
              pinsFull={pins.length >= MAX_PINS}
              {...actions}
            />
          ))}
        </ul>
      )}

      <p className="caution">Try-ons are AI-generated previews. Fit, colour and drape may differ from the real garment.</p>
    </main>
  );
}

interface ItemCardProps extends Pick<RailProps, 'onRetry' | 'onCheckAgain' | 'onUseImage' | 'onTogglePin' | 'onRemove'> {
  item: RailItem;
  now: number;
  pinned: boolean;
  pinsFull: boolean;
}

function ItemCard({ item, now, pinned, pinsFull, onRetry, onCheckAgain, onUseImage, onTogglePin, onRemove }: ItemCardProps) {
  const [picking, setPicking] = useState(false);
  const { product } = item;
  const done = item.status === 'success' && !!item.resultUrl;
  const broken = item.status === 'error' || item.status === 'failed';
  const rendering = item.status === 'pending' || item.status === 'preparing';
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
    <li className={`card ${item.status}${pinned ? ' pinned' : ''}`}>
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
            <div className={`overlay${rendering ? ' busy' : ''}`}>{overlay}</div>
          </>
        )}
      </div>
      <div className="info">
        <p className="title">{product.title}</p>
        <p className="muted">
          {storeName(product.store)}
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
          {done && (
            <button
              type="button"
              className={pinned ? 'pin on' : 'pin'}
              aria-pressed={pinned}
              disabled={!pinned && pinsFull}
              title={!pinned && pinsFull ? `Unpin one first (${MAX_PINS} at most)` : undefined}
              onClick={() => onTogglePin(item)}
            >
              {pinned ? 'Pinned' : 'Pin to compare'}
            </button>
          )}
          {item.errorCode === 'TIMEOUT' ? (
            <button type="button" onClick={() => onCheckAgain(item)}>
              Check again
            </button>
          ) : (
            broken && (
              <button type="button" onClick={() => onRetry(item)}>
                Retry
              </button>
            )
          )}
          <a href={product.url} target="_blank" rel="noreferrer">
            Open product
          </a>
          {product.images.length > 1 && !rendering && (
            <button type="button" className="link" aria-expanded={picking} onClick={() => setPicking(!picking)}>
              Other photos
            </button>
          )}
          <button type="button" className="link" onClick={() => onRemove(item)}>
            Remove
          </button>
        </div>
      </div>
      {picking && (
        <div className="picker">
          <p className="muted small">A clean shot of just the item works best. Each new photo is a new try-on.</p>
          <div className="thumbs">
            {product.images.slice(0, 8).map((url) => (
              <button
                type="button"
                key={url}
                className={url === item.imageUrl ? 'thumb current' : 'thumb'}
                aria-label={url === item.imageUrl ? 'Current photo' : 'Try on with this photo'}
                onClick={() => {
                  setPicking(false);
                  onUseImage(item, url);
                }}
              >
                <img src={url} alt="" />
              </button>
            ))}
          </div>
        </div>
      )}
    </li>
  );
}
