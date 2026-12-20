import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import type { Product } from '@/lib/adapters';
import type { TryOnAck } from '@/lib/messages';

const STYLE = `
  :host { all: initial; }
  .wrap { position: fixed; right: 24px; bottom: 24px; z-index: 2147483647; display: none;
          flex-direction: column; align-items: flex-end; gap: 8px; font: 14px/1.3 system-ui, sans-serif; }
  .wrap.visible { display: flex; }
  button { all: unset; cursor: pointer; display: flex; align-items: center; gap: 8px; background: #111;
           color: #fff; padding: 12px 18px; border-radius: 999px; font-weight: 600; letter-spacing: 0.01em;
           box-shadow: 0 6px 20px rgb(0 0 0 / 0.28); transition: transform 0.15s ease; }
  button:hover { transform: translateY(-1px); }
  button:focus-visible { outline: 3px solid #7c9cff; outline-offset: 2px; }
  button[disabled] { cursor: default; opacity: 0.85; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: #f5c26b; }
  .note { background: #fff; color: #111; padding: 6px 10px; border-radius: 8px; box-shadow: 0 2px 10px rgb(0 0 0 / 0.15); }
  .note:empty { display: none; }
`;

/**
 * The floating "Try on" button, in a closed shadow root so the store's CSS can't restyle it.
 * Attached to <html>, not <body>, so single-page apps that re-render the body keep it.
 */
export function mountTryOnButton(
  ctx: ContentScriptContext,
  detect: () => Product | null,
  onTryOn: (product: Product) => Promise<TryOnAck>,
) {
  const host = document.createElement('fitcheck-try-on');
  const shadow = host.attachShadow({ mode: 'closed' });
  shadow.innerHTML = `<style>${STYLE}</style>
    <div class="wrap"><div class="note" role="status"></div>
    <button type="button"><span class="dot"></span><span class="label">Try on</span></button></div>`;
  const wrap = shadow.querySelector<HTMLElement>('.wrap');
  const button = shadow.querySelector('button');
  const label = shadow.querySelector<HTMLElement>('.label');
  const note = shadow.querySelector<HTMLElement>('.note');
  if (!wrap || !button || !label || !note) throw new Error('FitCheck button failed to render');

  let product: Product | null = null;
  button.addEventListener('click', () => {
    // Read the page again now: a colour or size switch may have changed it since the last scan.
    const current = detect() ?? product;
    if (!current) return;
    button.disabled = true;
    // Send inside the click handler: the background needs this user gesture to open the side panel.
    onTryOn(current)
      .then((ack) => {
        note.textContent = ack.ok ? 'Added to your fitting room' : 'Open FitCheck from the toolbar icon';
      })
      .catch(() => {
        note.textContent = 'FitCheck was updated. Reload this page.';
      })
      .finally(() => {
        ctx.setTimeout(() => {
          note.textContent = '';
          button.disabled = false;
        }, 2_500);
      });
  });

  document.documentElement.append(host);
  ctx.onInvalidated(() => host.remove());

  return {
    setProduct(next: Product | null) {
      product = next;
      wrap.classList.toggle('visible', next !== null);
      button.setAttribute('aria-label', next ? `Try on ${next.title} with FitCheck` : 'Try on with FitCheck');
    },
  };
}
