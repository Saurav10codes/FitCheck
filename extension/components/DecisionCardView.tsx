import type { DecisionCard } from '@fitcheck/shared/contract';
import './decision-card.css';

const TONE_MARK = { plus: '+', neutral: '•', watch: '!' } as const;
const TONE_LABEL = { plus: 'In its favour', neutral: 'Information', watch: 'Caution' } as const;

/** A Decision Card. Every line rests on page facts (the server drops any that don't); the source ids aren't shown. */
export function DecisionCardView({ card }: { card: DecisionCard }) {
  return (
    <div className="decision-card">
      {card.model === 'mock' && <p className="dc-mock">Mock card: no model was called.</p>}
      <ul className="dc-signals">
        {card.signals.map((signal, i) => (
          <li key={i} className="dc-signal" data-tone={signal.tone}>
            <span className="dc-mark" title={TONE_LABEL[signal.tone]} aria-label={TONE_LABEL[signal.tone]}>
              {TONE_MARK[signal.tone]}
            </span>
            <span>{signal.text}</span>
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
