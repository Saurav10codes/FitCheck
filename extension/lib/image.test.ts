import { describe, expect, it } from 'vitest';
import { fitWithin, MAX_LONG_SIDE } from './image';

describe('fitWithin', () => {
  it('caps the long side and keeps the aspect ratio', () => {
    expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: 1600 });
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(2000, 2000)).toEqual({ width: MAX_LONG_SIDE, height: MAX_LONG_SIDE });
  });

  it('never scales up', () => {
    expect(fitWithin(800, 1200)).toEqual({ width: 800, height: 1200 });
  });
});
