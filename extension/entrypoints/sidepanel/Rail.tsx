import type { MeResponse } from '@fitcheck/shared/contract';
import { useEffect, useState } from 'react';
import { DecisionCardView } from '@/components/DecisionCardView';
import { Lightbox } from '@/components/Lightbox';
import { Wordmark } from '@/components/Logo';
import { displayTitle, formatPrice, storeName } from '@/lib/format';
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
  /** Throws with a readable message when the code is refused. */
  onRedeem(code: string): Promise<void>;
  onDeleteData(): void;
}

export function Rail({ items, pins, person, me, onCompare, onChangePhoto, onRedeem, onDeleteData, ...actions }: RailProps) {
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
        <button type="button" className="me" onClick={onChangePhoto} title="Change your photo" aria-label="Change your photo">
          <img src={person.photo} alt="" />
          <span className="me-edit" aria-hidden="true">
            ✎
          </span>
        </button>
        <div className="grow">
          <h1>
            <Wordmark size={18} />
          </h1>
          <p className="muted">Your fitting room</p>
        </div>
        {me?.mode === 'mock' && (
          <span className="chip mock" title="Results are watermarked placeholders, not real try-ons">
            Mock mode
          </span>
        )}
        {me?.mode === 'live' && (
          <span className="chip live" title="Live try-ons this install can still start">
            Live · {me.liveRemaining} left
          </span>
        )}
      </header>

      {pins.length > 0 && <CompareBar items={items} pins={pins} onCompare={onCompare} />}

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
              person={person}
              onChangePhoto={onChangePhoto}
              {...actions}
            />
          ))}
        </ul>
      )}

      <p className="caution">Try-ons are AI-generated previews. Fit, colour and drape may differ from the real garment.</p>
      <AccessCode onRedeem={onRedeem} />
      <button type="button" className="delete-data" onClick={onDeleteData}>
        Delete my data
      </button>
    </main>
  );
}

/** Judges and the owner unlock live try-ons with an access code. */
function AccessCode({ onRedeem }: Pick<RailProps, 'onRedeem'>) {
  const [code, setCode] = useState('');
  const [state, setState] = useState<{ busy?: boolean; error?: string; done?: boolean }>({});
  const submit = async () => {
    setState({ busy: true });
    try {
      await onRedeem(code);
      setCode('');
      setState({ done: true });
    } catch (error) {
      setState({ error: error instanceof Error ? error.message : String(error) });
    }
  };
  return (
    <details className="access">
      <summary>Have an access code?</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <input
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="Access code"
          autoComplete="off"
          aria-label="Access code"
        />
        <button type="submit" disabled={code.trim().length < 8 || state.busy}>
          Unlock
        </button>
      </form>
      {state.done && <p className="muted small">Live try-ons unlocked.</p>}
      {state.error && <p className="error small">{state.error}</p>}
    </details>
  );
}

/** Errors about the garment image: another photo of the item may work where retrying won't. */
const GARMENT_ERRORS = new Set(['GARMENT_REJECTED', 'IMAGE_REJECTED', 'UNSUPPORTED_IMAGE', 'IMAGE_TOO_LARGE']);

interface ItemCardProps
  extends Pick<RailProps, 'onRetry' | 'onCheckAgain' | 'onUseImage' | 'onTogglePin' | 'onRemove' | 'onChangePhoto'> {
  item: RailItem;
  now: number;
  pinned: boolean;
  pinsFull: boolean;
  /** The current photo: the full-screen view becomes a before/after slider when it made this try-on. */
  person: Person;
}

function ItemCard(props: ItemCardProps) {
  const { item, now, pinned, pinsFull, person, onRetry, onCheckAgain, onUseImage, onTogglePin, onRemove, onChangePhoto } = props;
  const [picking, setPicking] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const { product } = item;
  const done = item.status === 'success' && !!item.resultUrl;
  const broken = item.status === 'error' || item.status === 'failed';
  const rendering = item.status === 'pending' || item.status === 'preparing';
  const seconds = Math.max(0, Math.round((now - item.addedAt) / 1000));
  const title = displayTitle(product.title);
  const pill = {
    'needs-photo': 'Waiting for your photo',
    preparing: 'Preparing',
    pending: `Rendering · ${seconds} s`,
    success: 'Loading',
    failed: 'Not rendered',
    error: 'Not rendered',
  }[item.status];

  return (
    <li className="card" data-status={item.status} data-pinned={pinned || undefined}>
      <div className="frame">
        {done ? (
          <>
            <button type="button" className="zoom" aria-label="Show the try-on full size" onClick={() => setZoomed(true)}>
              <img src={item.resultUrl} alt={`You wearing ${title} (AI-generated preview)`} />
            </button>
            <span className="badge ai">AI-generated preview</span>
            {item.mode === 'mock' && <span className="badge mock">Mock</span>}
          </>
        ) : (
          <>
            <img className="garment" src={item.imageUrl} alt={title} />
            <span className={`state-pill${rendering ? ' busy' : ''}`}>{pill}</span>
          </>
        )}
      </div>
      <div className="info">
        <p className="eyebrow">
          {storeName(product.store)}
          {product.price ? ` · ${formatPrice(product.price, product.currency)}` : ''}
        </p>
        <p className="title">{title}</p>
        <StatusLine item={item} />
        {done && (
          <button
            type="button"
            className={pinned ? 'pin on' : 'pin'}
            aria-pressed={pinned}
            disabled={!pinned && pinsFull}
            title={!pinned && pinsFull ? `Unpin one first (${MAX_PINS} at most)` : undefined}
            onClick={() => onTogglePin(item)}
          >
            {pinned ? '✓ Pinned' : 'Pin to compare'}
          </button>
        )}
        {broken &&
          // The one next step that can work for this error.
          (item.errorCode === 'TIMEOUT' ? (
            <button type="button" onClick={() => onCheckAgain(item)}>
              Check again
            </button>
          ) : item.errorCode === 'PERSON_PHOTO_REJECTED' ? (
            <button type="button" onClick={onChangePhoto}>
              Change photo
            </button>
          ) : GARMENT_ERRORS.has(item.errorCode ?? '') ? (
            product.images.length > 1 && (
              <button type="button" onClick={() => setPicking(true)}>
                Pick another photo
              </button>
            )
          ) : (
            <button type="button" onClick={() => onRetry(item)}>
              Retry
            </button>
          ))}
      </div>
      <div className="secondary">
        <a href={product.url} target="_blank" rel="noreferrer">
          Open on {storeName(product.store)} ↗
        </a>
        {product.images.length > 1 && !rendering && (
          <button type="button" aria-expanded={picking} onClick={() => setPicking(!picking)}>
            Other photos
          </button>
        )}
        <button type="button" onClick={() => onRemove(item)}>
          Remove
        </button>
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
      <DecisionSection item={item} />
      {zoomed && item.resultUrl && (
        <Lightbox
          src={item.resultUrl}
          alt={`You wearing ${title} (AI-generated preview)`}
          mock={item.mode === 'mock'}
          before={item.personHash === person.personHash ? person.photo : undefined}
          onClose={() => setZoomed(false)}
        />
      )}
    </li>
  );
}

/** One line under the title saying where this item stands. */
function StatusLine({ item }: { item: RailItem }) {
  switch (item.status) {
    case 'preparing':
      return <p className="status muted">Preparing the garment photo…</p>;
    case 'pending':
      return <p className="status muted">Rendering on your photo. Most finish in under 30 s.</p>;
    case 'needs-photo':
      return <p className="status muted">{item.message ?? 'Add your photo to see this on you.'}</p>;
    case 'success':
      return (
        <p className="status muted">
          {item.cached
            ? 'From your saved try-ons: no credit used'
            : item.latencyMs
              ? `Rendered in ${(item.latencyMs / 1000).toFixed(1)} s`
              : 'Rendered'}
        </p>
      );
    default:
      return (
        <p className="status error" role="alert">
          {item.message ?? "Couldn't render this item."}
          {(item.errorCode === 'QUOTA_EXCEEDED' || item.errorCode === 'DEMO_MODE') &&
            ' Have an access code? Enter it at the bottom of this panel.'}
        </p>
      );
  }
}

/** What is pinned, and what to do next: pinning a second item unlocks the comparison. */
function CompareBar({ items, pins, onCompare }: { items: RailItem[]; pins: string[]; onCompare(): void }) {
  const pinned = pins.map((key) => items.find((item) => item.garmentKey === key)).filter((item) => item?.resultUrl);
  const ready = pins.length >= 2;
  return (
    <div className="compare-bar">
      <div className="pinned-thumbs" aria-hidden="true">
        {pinned.map((item) => (
          <img key={item!.garmentKey} src={item!.resultUrl} alt="" />
        ))}
      </div>
      <span className="grow">{ready ? `${pins.length} pinned` : `Pin ${2 - pins.length} more to compare`}</span>
      <button type="button" className="primary" disabled={!ready} onClick={onCompare}>
        Compare
      </button>
    </div>
  );
}

/** The item's Decision Card, collapsed to its summary until opened. */
function DecisionSection({ item }: { item: RailItem }) {
  const reading = (item.status === 'pending' || item.status === 'success') && !!item.product.snippets;
  if (item.card) {
    return (
      <details className="decision">
        <summary>
          <strong>Decision card</strong> · {item.card.summary}
        </summary>
        <DecisionCardView card={item.card} />
      </details>
    );
  }
  if (item.cardFailed) return <p className="decision muted small">Decision card unavailable for this item.</p>;
  if (reading) return <p className="decision muted small">Reading the product page for its decision card…</p>;
  return null;
}
