/**
 * Base URL of the FitCheck API (`web/`). Local dev runs on its own port (3000 is often taken);
 * the release build sets WXT_API_BASE_URL to the deployed API (docs/deploy.md).
 */
export const API_BASE_URL: string = import.meta.env.WXT_API_BASE_URL || 'http://localhost:3210';
