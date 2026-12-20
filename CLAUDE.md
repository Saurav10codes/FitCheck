# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

## 5. Plans and Notes

Save every plan, design note or next-steps list as a markdown file in the docs folder, and commit it with the code.

## 6. Never Commit Local Secrets

- Never commit any `.env.local` file (`frontend/.env.local`, `backend/.env.local`), nor the local `.env.local` line in `.gitignore`. They stay on this machine only.
- Stage files by name (`git add <path>`). Never use `git commit -a` / `-am` or `git add -A` / `git add .`.
- Before every commit, run `git diff --cached --stat` and check that no `.env*` file and no `.gitignore` change is listed unless the task is about them.

## 7. FitCheck Project Rules

FitCheck is a Chrome MV3 extension (`extension/`: WXT + React + TypeScript) plus a Next.js app on Vercel (`web/`: companion site + API proxy, Supabase Postgres + Storage). Shoppers try on garments from Zara, H&M, Myntra and Uniqlo product pages through the Clothsy AI API, compare up to 3 items across stores, and get cited Decision Cards from Claude. Full plan: `docs/PLAN.md`. Hackathon deadline Dec 31, 2026; judging Jan 1–8, 2027, so keep the deployed backend working through Jan 8.

Commands: add them here once the workspace is scaffolded.

**Secrets and data**
- `CLOTHSY_API_KEY`, `ANTHROPIC_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` live only in `web/` server code and `web/.env.local` (covered by §6). Never put them in `extension/`, client components or any `NEXT_PUBLIC_*` variable.
- The shopper's photo stays on the device. The server keeps only Clothsy image IDs, hashes and result images. Never log image bytes or tokens.
- The backend never fetches retailer pages or images. Garment bytes always come from the extension.

**Credits are finite (100 expected, maybe 20)**
- `CLOTHSY_MODE` defaults to `mock`; set `live` only on purpose. Tests never call live Clothsy or Claude.
- Every try-on goes through `web/lib/tryon-service.ts` (cache → quota and credit floor → idempotency). Nothing else calls Clothsy `POST /tryons`.
- Retry only 429 and 5xx, with the same `Idempotency-Key`. Never retry a 4xx unchanged.

**Clothsy facts** (https://clothsyai.fabricvton.com/docs/api)
- Image IDs (about 162 chars; don't length-validate) and `resultUrl` expire after 24h, so copy result bytes to Supabase Storage on success.
- Per-account limits: 12 try-on starts, 30 uploads and 60 polls a minute. Inputs: JPEG/PNG up to 4 MB. We send JPEG ≤1600 px and ≤1.5 MB, because Vercel caps request bodies at 4.5 MB.
- Send `consent: true` only for installs with recorded consent.

**Trust**
- Every try-on image shows a visible "AI-generated preview" label. Serve Clothsy result bytes unmodified so their embedded AI label survives.
- Mock output is watermarked and never presented as a real result.

**Claude (Decision Cards)**
- Use model `claude-opus-5-5` with structured outputs and an explicit `effort`. Enable server-side `fallbacks: "default"`. Check `stop_reason` before reading content. No prefill.
- Citations are our own snippet IDs, because the API's citations feature can't be combined with structured outputs. Drop any card line whose sources don't exist.
- Read the claude-api skill's TypeScript docs before writing Claude code.

**Scope**
- Out of scope (decided 2026-12-20): friend vote links, outfit stacking, agentic look-alike search, Depop. Don't build them unless asked.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.
