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
  const dialog = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  // Callers pass a new onClose on every render (the panel re-renders each second while items render);
  // reading it from a ref keeps the effect below to one run, so focus isn't pulled back every second.
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current();
      // Keep Tab inside the dialog: it has only the slider (when shown) and the close button.
      if (event.key === 'Tab' && dialog.current) {
        const focusable = [...dialog.current.querySelectorAll<HTMLElement>('input, button')];
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      opener?.focus();
    };
  }, []);

  return (
    <div ref={dialog} className="lightbox" role="dialog" aria-modal="true" aria-label={alt} onClick={onClose}>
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
