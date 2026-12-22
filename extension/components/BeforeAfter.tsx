import { type CSSProperties, useState } from 'react';
import './before-after.css';

/**
 * Your photo and the try-on on top of each other: drag (or use the arrow keys) to reveal one or the
 * other. Opens with a short CSS sweep so the change is visible (skipped for reduced-motion users);
 * touching the slider ends it.
 */
export function BeforeAfter({ before, after, alt, mock }: { before: string; after: string; alt: string; mock?: boolean }) {
  const [split, setSplit] = useState(50);
  const [intro, setIntro] = useState(true);
  const stopIntro = () => setIntro(false);

  return (
    <div className={intro ? 'ba intro' : 'ba'} style={{ '--split': `${split}%` } as CSSProperties}>
      <img className="ba-after" src={after} alt={alt} />
      <img className="ba-before" src={before} alt="" />
      <span className="ba-line" aria-hidden="true">
        <span className="ba-knob">‹ ›</span>
      </span>
      <span className="ba-label left">Your photo</span>
      <span className="ba-label right">AI-generated preview</span>
      {mock && <span className="ba-label mock">Mock</span>}
      <input
        className="ba-range"
        type="range"
        min={0}
        max={100}
        step={1}
        value={split}
        aria-label="Drag to compare your photo with the try-on"
        onPointerDown={stopIntro}
        onKeyDown={stopIntro}
        onChange={(event) => {
          stopIntro();
          setSplit(Number(event.target.value));
        }}
      />
    </div>
  );
}
