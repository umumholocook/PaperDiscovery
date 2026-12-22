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
- `scripts/preview.sh [port]` builds, then serves `_site/` under `/PaperDiscovery/` with
  `python3 -m http.server`, mirroring the Pages URL path so path bugs show up locally.
- Manual deploy: Actions tab → "Deploy site to GitHub Pages" → Run workflow (`workflow_dispatch`).

## Current state
`site/index.html` is a placeholder. No framework chosen yet.
