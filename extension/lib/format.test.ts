import { describe, expect, it } from 'vitest';
import { displayTitle } from './format';

describe('displayTitle', () => {
  it('turns all-caps titles into sentence case and leaves the rest alone', () => {
    expect(displayTitle('REVERSIBLE FAUX FUR BOMBER JACKET')).toBe('Reversible faux fur bomber jacket');
    expect(displayTitle('Relaxed Fit Sweatshirt')).toBe('Relaxed Fit Sweatshirt');
    expect(displayTitle('Decathlon Forclaz - Men Black MT50 Jacket')).toBe('Decathlon Forclaz - Men Black MT50 Jacket');
    expect(displayTitle('UV')).toBe('UV');
  });
});
