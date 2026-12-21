import { defineConfig } from 'wxt';

// Day-1 spike build: wildcard subdomains let the spikes discover each store's real image
// hosts. Narrow these to the confirmed hosts before building the release zip (docs/PLAN.md §9).
const STORE_AND_CDN_HOSTS = [
  'https://*.zara.com/*',
  'https://*.zara.net/*',
  'https://*.hm.com/*',
  'https://*.myntra.com/*',
  'https://*.myntassets.com/*',
  'https://*.uniqlo.com/*',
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
