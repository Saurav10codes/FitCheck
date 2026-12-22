import type { DecisionCard } from '@fitcheck/shared/contract';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DecisionCardView } from './DecisionCardView';

const card: DecisionCard = {
  summary: 'Wide straight sweat pants.',
  signals: [
    { topic: 'fit', text: 'Deep rise.', tone: 'plus', sources: ['S1'] },
    { topic: 'fabric', text: '67% polyester, 33% cotton.', tone: 'neutral', sources: ['S2'] },
    { topic: 'care', text: 'Do not tumble dry.', tone: 'watch', sources: ['S3'] },
  ],
  unknowns: [],
  model: 'qwen/qwen3.8-27b',
};

describe('DecisionCardView', () => {
  // The side panel styles `.plus` as a 32 px circle, and rows classed by their tone turned into one.
  it('marks each row with its tone as data, never as a bare class a page could also style', () => {
    const html = renderToStaticMarkup(<DecisionCardView card={card} />);
    const classes = [...html.matchAll(/class="([^"]*)"/g)].flatMap((match) => match[1]!.split(' '));
    for (const tone of ['plus', 'neutral', 'watch']) {
      expect(classes).not.toContain(tone);
      expect(html).toContain(`data-tone="${tone}"`);
    }
  });
});
