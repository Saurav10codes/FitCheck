import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import type { Message, PanelOpenEvent } from '@/lib/messages';

const STYLE = `
  :host { all: initial; }
  .wrap { position: fixed; right: 20px; bottom: 20px; z-index: 2147483647; display: flex;
          flex-direction: column; align-items: flex-end; gap: 6px; font: 13px/1.3 system-ui, sans-serif; }
  button { all: unset; cursor: pointer; background: #111; color: #fff; padding: 10px 16px;
           border-radius: 999px; font-weight: 600; box-shadow: 0 4px 16px rgb(0 0 0 / 0.25); }
  button:focus-visible { outline: 2px solid #4f8cff; outline-offset: 2px; }
  output { background: #fff; color: #111; padding: 4px 8px; border-radius: 6px; }
  output:empty { display: none; }
`;

/**
 * Spike (a): a floating "Try on" button inside a closed shadow root, so the store's CSS can't
 * restyle it. Attached to <html>, not <body>, so single-page apps that re-render the body keep it.
 */
export function mountSpikeButton(ctx: ContentScriptContext): void {
  const host = document.createElement('fitcheck-spike');
  const shadow = host.attachShadow({ mode: 'closed' });
  shadow.innerHTML = `<style>${STYLE}</style><div class="wrap"><output></output><button type="button">Try on · FitCheck</button></div>`;
  const button = shadow.querySelector('button');
  const output = shadow.querySelector('output');
  if (!button || !output) return;

  button.addEventListener('click', () => {
    // Send inside the click handler so the background still has the user gesture for sidePanel.open().
    browser.runtime.sendMessage({ type: 'OPEN_PANEL' } satisfies Message).then(
      (event: PanelOpenEvent | undefined) => {
        output.textContent = event?.ok ? 'Side panel opened' : `Failed: ${event?.error ?? 'no response'}`;
      },
      (error: unknown) => {
        output.textContent = `Failed: ${String(error)}`;
      },
    );
  });

  document.documentElement.append(host);
  ctx.onInvalidated(() => host.remove());
}
