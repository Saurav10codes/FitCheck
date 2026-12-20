import { useEffect, useRef } from 'react';
import './lightbox.css';

/** A try-on shown whole, in focus. Closes with ×, Escape or a click outside the image. */
export function Lightbox({ src, alt, mock, onClose }: { src: string; alt: string; mock?: boolean; onClose(): void }) {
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
        <img src={src} alt={alt} />
        <span className="lightbox-badge ai">AI-generated preview</span>
        {mock && <span className="lightbox-badge mock">Mock</span>}
      </figure>
      <button ref={closeButton} type="button" className="lightbox-close" aria-label="Close" onClick={onClose}>
        ×
      </button>
    </div>
  );
}
