import { defineConfig } from 'wxt';

// The store pages and image servers confirmed in docs/day1-spikes.md. Nothing broader.
const STORE_AND_CDN_HOSTS = [
  'https://www.zara.com/*',
  'https://static.zara.net/*',
  'https://www2.hm.com/*',
  'https://image.hm.com/*',
  'https://www.myntra.com/*',
  'https://assets.myntassets.com/*',
  'https://www.uniqlo.com/*',
  'https://image.uniqlo.com/*',
];

// Same value as lib/config.ts (which reads it at build time through import.meta.env).
const API_BASE_URL = process.env.WXT_API_BASE_URL || 'http://localhost:3210';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'FitCheck',
    description: 'Try on across stores, decide in one place.',
    permissions: ['sidePanel', 'storage', 'alarms', 'scripting'],
    host_permissions: [...STORE_AND_CDN_HOSTS, `${API_BASE_URL}/*`],
    // The toolbar icon opens the side panel (fallback for the in-page button).
    action: { default_title: 'Open FitCheck' },
  },
});
