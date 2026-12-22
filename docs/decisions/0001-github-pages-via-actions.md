# 0001: Host on GitHub Pages, deployed from `site/` via Actions

Date: 2026-12-21 · Status: accepted

## Decision
Publish the `site/` folder to GitHub Pages using the official Actions deploy flow,
and keep project knowledge in `docs/` (not published).

## Why
- The owner asked for GitHub's website service.
- Pages' branch-folder mode only allows `/` or `/docs`; `/docs` is reserved for knowledge,
  so Actions deployment from `site/` keeps the two separate and leaves room for a build step later.
