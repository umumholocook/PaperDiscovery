# 0003: Gemini free tier from the browser; history in IndexedDB with optional GitHub sync

Date: 2026-12-21 · Status: accepted; LLM choice extended by [0005](0005-gemini-or-openrouter.md)

## Decision
- LLM: Google Gemini API called directly from the browser with the user's own free-tier key, stored
  in `localStorage` only. Model is selectable (list fetched from the API).
- Language: English by default; Traditional Chinese selectable for UI and AI prose.
- History: IndexedDB, plus optional sync of each topic as `reviews/<id>.json` to a GitHub repo using
  a fine-grained token (Contents: read/write) stored in `localStorage`.
- The owner accepted syncing into the public repo, and asked about going private. GitHub Pages on a
  private repo needs a paid plan, so the sync repo is configurable: keep this repo public for the
  site and point sync at a separate private repo.

## Why
Free, no server, no secrets in the repo. Saves in `reviews/` don't touch `site/`, so they don't redeploy.
