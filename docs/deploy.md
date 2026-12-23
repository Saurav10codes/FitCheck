# Deploy runbook

_Day 7 (Dec 26 target). The backend runs locally until this is done. Nothing here spends Clothsy credits._

## 1. GitHub repository

1. Create a **public** repository on GitHub (judges and Devpost link to it). Don't add a README or licence there: the repo already has history.
2. Push: `git remote add origin <repo-url>` then `git push -u origin master`.
3. Check that no `.env*` file was pushed (`git ls-files | grep -i env` should list only `web/.env.example`).

## 2. Vercel project

1. Vercel → **Add New → Project** → import the repository.
2. **Root Directory:** `web`. Framework: Next.js (detected). Keep "Include files outside the Root Directory" **on**: `web` uses the workspace package `shared/`.
3. **Region:** Settings → Functions → choose the region closest to the Supabase project (Supabase → Project Settings → General → Region). Each Supabase round trip from a laptop took 220–690 ms; in the same region it is a few ms.
4. **Environment variables** (Production):

| Name | Value |
|---|---|
| `CLOTHSY_MODE` | `live` |
| `CLOTHSY_API_KEY` | the Clothsy key |
| `SUPABASE_URL` | Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase secret key |
| `GROQ_API_KEY` | the Groq key |
| `JUDGE_CODES` | `CODE:3,…` judge codes (made on Day 11) plus the owner code |
| `CREDIT_FLOOR` | `6` |
| `DEFAULT_LIVE_QUOTA` | `0` |
| `CRON_SECRET` | a random string of 32+ characters (Vercel sends it to the keep-alive cron) |
| `NEXT_PUBLIC_GITHUB_URL` | `https://github.com/<owner>/<repo>` |

5. Deploy. The daily cron in `web/vercel.json` calls `/api/cron/keepalive` so the free Supabase project never pauses during judging (Jan 1–8).

## 3. Check the deployment

- `https://<app>.vercel.app/api/v1/health` → `{"ok":true,…,"clothsyMode":"live"}`.
- `https://<app>.vercel.app/api/cron/keepalive` without the secret → 401.
- The home, `/privacy` and `/judges` pages load and link to the GitHub releases.

## 4. Extension release zip

1. Build against the deployed API: `WXT_API_BASE_URL=https://<app>.vercel.app pnpm --filter extension zip`. The manifest's host permission and the API calls both use that address.
2. Rename `extension/.output/extension-<version>-chrome.zip` to `fitcheck-extension.zip` and attach it to a GitHub release (the site links to `releases/latest`).
3. Load the zip in a clean Chrome profile and run the manual checklist (`docs/manual-test.md`) against the deployed API.
4. Run `pnpm --filter extension build` afterwards: `zip` leaves the unpacked build pointing at the deployed API, which spends live credits.
