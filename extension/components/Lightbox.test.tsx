// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import { Lightbox } from './Lightbox';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it('keeps focus where the shopper put it when the page re-renders, and returns it on close', async () => {
  const opener = document.createElement('button');
  document.body.append(opener);
  opener.focus();
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  // Each render passes a new onClose, as the side panel does every second while items render.
  const show = (open: boolean) =>
    act(() => root.render(open ? <Lightbox src="/result.jpg" before="/photo.jpg" alt="Try-on" onClose={() => {}} /> : null));

  await show(true);
  expect(document.activeElement).toBe(host.querySelector('.lightbox-close'));
  const slider = host.querySelector('input')!;
  slider.focus();
  await show(true);
  expect(document.activeElement).toBe(slider);

  await show(false);
  expect(document.activeElement).toBe(opener);
});
