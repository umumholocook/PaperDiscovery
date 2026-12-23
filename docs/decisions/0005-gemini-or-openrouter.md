# 0005: AI provider is Gemini or OpenRouter, user's choice

Date: 2026-12-22 · Status: accepted · Extends the LLM part of [0003](0003-gemini-browser-and-sync.md)

## Decision
- The user supplies a Gemini key, an OpenRouter key, or both. One key: that provider is used. Both: a chooser
  appears in Settings. The provider in use is pinned on save, so adding a second key never switches silently.
- Defaults (in `PROVIDERS`, `site/js/llm.js`): `gemini-3.8-flash` and `google/gemma-4-31b-it:free`.
  Both are free as of this date.
- Each review records the provider and model that wrote it (`run.ai`).

## Why these defaults
- `gemini-2.5-flash` (the original default) is deprecated and Google reroutes it to `gemini-3.5-flash-lite`.
  Saved settings with the old default are upgraded on load.
- `openrouter/free` picks a random free model, some very small, so quality would vary between calls.
  Several `:free` models also carry an expiry date; the chosen one had none.
- Gemini 3+ deprecates `temperature`, so it is no longer sent.

## Limits and gotchas
- OpenRouter free models: 20 requests/min and 50/day (1,000/day after buying $10 of credits). A review is ~10.
- A daily-cap 429, or a reset more than 2 minutes away, fails at once instead of retrying.
- OpenRouter can return an upstream error inside an HTTP 200 body; `READ.openrouter` handles it.
- OpenRouter keys can't be restricted to a website, so the tutorial tells users to set a credit limit.
- Model names go stale. Check both defaults when reviews start failing with 404.
