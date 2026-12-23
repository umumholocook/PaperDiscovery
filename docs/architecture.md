# Architecture

## Hosting
- GitHub Pages, deployed by GitHub Actions (`.github/workflows/pages.yml`).
- Only `site/` is published. `docs/` and everything else stay out of the site.
- Pages source must be set to "GitHub Actions" in repo settings (one-time).
- Project URL: `https://umumholocook.github.io/PaperDiscovery/` — the site is served under the
  `/PaperDiscovery/` path, so use relative links, not root-absolute ones (`/foo`).

## Constraints from GitHub Pages
- Static files only: no server, no secrets at runtime. Anything needing a key must run in
  GitHub Actions (secrets) and write static output, or call a public API from the browser.
- Scheduled workflows (cron) can rebuild data periodically.

## Build and preview
- `scripts/build.sh` turns `site/` into `_site/` (gitignored). CI and local preview both call it,
  so local preview matches the deployed site. Any future build step goes in this script.
- `scripts/preview.sh [port]` serves `site/` directly under `/PaperDiscovery/` with `python3 -m http.server`,
  mirroring the Pages URL path. Edits show on reload. (Valid only while `build.sh` is a plain copy.)
- Manual deploy: Actions tab → "Deploy site to GitHub Pages" → Run workflow (`workflow_dispatch`).

## Code layout (no framework, no build step; native ES modules)
- `site/index.html`, `site/css/app.css`: shell and styles (light/dark).
- `site/js/app.js`: UI state, tabs, brief form, settings dialog, actions.
- `site/js/pipeline.js`: brief → retrieve → screen → analyse → validate; all LLM prompts live here.
- `site/js/openalex.js`: OpenAlex client; the peer-review filter is `PEER_REVIEWED`.
- `site/js/llm.js`: Gemini and OpenRouter clients, provider selection, rate-limit retry
  (see [decisions/0005](decisions/0005-gemini-or-openrouter.md)).
- `site/js/render.js`: section renderers; all untrusted text passes through `esc()`.
- `site/js/store.js`: prefs and keys (see [decisions/0004](decisions/0004-key-storage.md)), topics (IndexedDB), GitHub sync (`reviews/<id>.json`).
- `site/js/i18n.js`: UI strings, `en` and `zh-TW`.
- `site/js/tutorial.js`: setup tutorial (Gemini or OpenRouter, OpenAlex, GitHub sync keys) with inline Test & save;
  shown automatically when no AI key is set. OpenAlex keys can be requested by email via
  `POST https://api.openalex.org/api-keys` (user enters their own email; key works after they click the link).

## Gotchas
- OpenAlex: `search` costs ~$0.001, filter/list calls ~$0.0001; no-key budget is $0.10/day shared per IP.
- A review makes ~10 AI calls (1 brief + ~5 screening batches + 4 sections); free-tier 429s are retried
  using the API's `retryDelay`.
- Topic status `running` left over from a closed tab is reset to an error on load.

## Testing without an AI key
Run the pipeline in Node with `fetch` stubbed for `generativelanguage` / `openrouter.ai` URLs (real OpenAlex), then drive the
UI with puppeteer-core + local Chrome against `scripts/preview.sh`. Inject a topic with
`(await import('./js/store.js')).putTopic(t)` from the page.
