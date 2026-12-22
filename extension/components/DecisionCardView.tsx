import { type DecisionCard, IMAGE_SOURCE, type Snippet } from '@fitcheck/shared/contract';
import './decision-card.css';

const TONE_MARK = { plus: '+', neutral: '•', watch: '!' } as const;
const TONE_LABEL = { plus: 'In its favour', neutral: 'Information', watch: 'Caution' } as const;

/** Hover text for a source chip: the exact page text a line rests on. */
export function sourceText(source: string, snippets: Snippet[] = []): string {
  if (source === IMAGE_SOURCE) return 'From the product photo';
  return snippets.find((s) => s.id === source)?.text ?? source;
}

export function SourceChip({ label, title }: { label: string; title: string }) {
  return (
    <span className="source" title={title}>
      {label}
    </span>
  );
}

/** A Decision Card: every line shows which page facts it rests on. */
export function DecisionCardView({ card, snippets }: { card: DecisionCard; snippets?: Snippet[] }) {
  return (
    <div className="decision-card">
      {card.model === 'mock' && <p className="dc-mock">Mock card: no model was called.</p>}
      <ul className="dc-signals">
        {card.signals.map((signal, i) => (
          <li key={i} className="dc-signal" data-tone={signal.tone}>
            <span className="dc-mark" title={TONE_LABEL[signal.tone]} aria-label={TONE_LABEL[signal.tone]}>
              {TONE_MARK[signal.tone]}
            </span>
            <span>
              {signal.text}{' '}
              {signal.sources.map((source) => (
                <SourceChip key={source} label={source} title={sourceText(source, snippets)} />
              ))}
            </span>
          </li>
        ))}
      </ul>
      {card.unknowns.length > 0 && (
        <p className="dc-unknowns">
          <strong>Not on the page:</strong> {card.unknowns.join(' · ')}
        </p>
      )}
    </div>
  );
}
