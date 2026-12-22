import './ai-label.css';

/**
 * The label every try-on carries: a flat strip along the image's bottom edge. Mock results say so
 * instead. `left` adds a second label at the other end (the slider's "Your photo").
 */
export function AiLabel({ mock, left }: { mock?: boolean; left?: string }) {
  return (
    <span className="ai-label" data-mock={mock || undefined}>
      {left && <span>{left}</span>}
      <span>{mock ? 'Mock preview' : 'AI-generated preview'}</span>
    </span>
  );
}
