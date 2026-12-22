import { useEffect, useRef } from 'react';
import { BeforeAfter } from './BeforeAfter';
import './lightbox.css';

/**
 * A try-on shown whole, in focus. With `before` (the photo that made it) it becomes a before/after
 * slider. Closes with ×, Escape or a click outside the image.
 */
export function Lightbox({
  src,
  alt,
  mock,
  before,
  onClose,
}: {
  src: string;
  alt: string;
  mock?: boolean;
  before?: string;
  onClose(): void;
}) {
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={alt} onClick={onClose}>
      <figure onClick={(event) => event.stopPropagation()}>
        {before ? (
          <BeforeAfter before={before} after={src} alt={alt} mock={mock} />
        ) : (
          <>
            <img src={src} alt={alt} />
            <span className="lightbox-badge ai">AI-generated preview</span>
            {mock && <span className="lightbox-badge mock">Mock</span>}
          </>
        )}
      </figure>
      <button ref={closeButton} type="button" className="lightbox-close" aria-label="Close" onClick={onClose}>
        ×
      </button>
    </div>
  );
}
